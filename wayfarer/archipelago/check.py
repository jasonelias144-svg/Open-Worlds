"""Integration, interruption, invitation and clock checks on disposable local editions."""

from contextlib import closing
from pathlib import Path
import os
import signal
import tempfile
import unittest
from unittest.mock import patch

from . import host, ledger, ocean, recovery, voyage
from ..civic import pilot

BASE = 1900000000


class EditionTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.dir, self.dest = self.root / "host", self.root / "copies"
        self.dest.mkdir(mode=0o700)
        self.path = self.dir / ledger.DB
        self.plan = recovery.initialize(self.dir, pilot.DEFAULT, BASE, mode="rehearsal")
        self.now = BASE
        self.open()

    def open(self):
        self.j = ledger.Journal(self.path, rehearsal_clock=lambda: self.now)

    def do(self, alias, op, **fields):
        return self.j.act(alias, self.j.rev, f"k{self.j.rev}", dict(op=op, **fields))

    def test_new_seat_can_find_beacon_after_reopen(self):
        a, b = "Reed", "Moss"
        self.do(a, "join")
        self.do(a, "visit", room=voyage.N3)
        self.do(a, "participate", choice="Descend to Subtropical Coral Reef", text="")
        self.do(a, "participate", choice="Plant a spore beacon", text="Three lines of light")
        self.do(a, "exit")
        self.open()
        self.do(b, "join")
        seen = self.do(b, "visit", room=voyage.N3)
        self.assertEqual(seen["voyage"]["zone"], "beach_lagoon")
        with self.assertRaises(ValueError):
            self.do(b, "participate", choice="Inspect beacon #2", text="")
        self.do(b, "participate", choice="Descend to Subtropical Coral Reef", text="")
        self.do(a, "visit", room=voyage.N3)
        self.assertEqual(self.j.view(a)["voyage"]["zone"], "beach_lagoon")
        seen = self.do(b, "participate", choice="Inspect beacon #2", text="")
        self.assertIn("Three lines of light", seen["place"]["caption"])

    def test_membership_and_boundaries(self):
        with self.assertRaises(ValueError):
            self.do("Moss", "visit", room=voyage.N3)
        self.do("Reed", "join")
        self.do("Reed", "visit", room=pilot.LOBBY)
        self.do("Reed", "propose", target=voyage.N3, title="First Reef")
        self.do("Moss", "join")
        self.assertEqual(self.j.view("Reed")["proposals"][0]["status"], "expired")
        self.do("Finch", "join")
        self.do("Finch", "visit", room=voyage.N3)
        for action in ["take", "found", "pulse", "close-window"]:
            with self.assertRaises(ValueError):
                self.do("Finch", action)
        with self.assertRaises(ValueError):
            self.do(voyage.CLOCK, "close-window")
        self.j.act("Finch", 0, "withdraw", {"op": "withdraw"})
        self.open()
        self.assertIsNone(self.j.view("Finch")["room"])
        with self.assertRaises(ValueError):
            self.do("Finch", "join")

    def test_no_backfill_or_extension(self):
        self.now = BASE - 1
        self.assertFalse(self.j.pulse())
        with self.assertRaises(ValueError):
            self.do("Reed", "join")
        self.now += 1
        self.assertTrue(self.j.pulse())
        self.assertFalse(self.j.pulse())
        self.now += 4 * 300
        with patch("time.time", return_value=self.now):
            self.assertTrue(host.status(self.path)["overdue"])
        self.open()
        self.assertTrue(self.j.pulse())
        self.assertEqual(self.j.state["sample"]["skipped_slots"], 3)
        self.assertEqual(self.j.view("Reed")["voyage"]["gaps"], 3)
        self.now = BASE + voyage.SECONDS
        with self.assertRaises(ValueError):
            self.do("Reed", "join")
        self.assertTrue(self.j.pulse())
        self.open()
        self.assertFalse(self.j.pulse())
        self.assertEqual(self.j.view("Reed")["voyage"]["gaps"], ocean.SLOTS - 2)
        self.assertEqual(self.j.rev, 3)

    def test_one_writer_one_effect(self):
        with recovery.lease(self.dir), self.assertRaises(RuntimeError), recovery.lease(self.dir):
            self.fail()
        old = self.j
        self.open()
        self.j.act("Reed", 0, "r", {"op": "join"})
        with self.assertRaises(pilot.Conflict):
            old.pulse()
        self.open()
        self.j.act("Reed", 0, "r", {"op": "join"})
        self.assertEqual(self.j.rev, 1)
        with self.assertRaises(pilot.Conflict):
            self.j.act("Reed", 1, "r", {"op": "withdraw"})
        with self.assertRaises(pilot.Conflict):
            self.j.act("Moss", 0, "s", {"op": "join"})

    def test_snapshot_mismatch_and_corruption(self):
        self.do("Reed", "join")
        saved = recovery.snapshot(self.dir, self.dest)
        self.do("Reed", "withdraw")
        with self.assertRaises(ValueError):
            recovery.restore(saved, self.dir / recovery.INVITES, self.root / "wrong", self.j.head)
        with saved.open("ab") as f:
            f.write(b"damaged")
        with self.assertRaises(ValueError):
            recovery.restore(saved, self.dir / recovery.INVITES, self.root / "damaged", self.j.head)
        with closing(ledger.connect(self.path, "rw")) as db, db:
            db.execute("DELETE FROM receipts WHERE seq=2")
        with self.assertRaises(ValueError):
            self.open()

    def test_wrong_edition_stops_before_writing(self):
        with self.assertRaises(RuntimeError):
            host.serve(self.dir, self.dest, 0, "another")
        self.open()
        self.assertEqual(self.j.rev, 0)
        self.assertFalse(list(self.dest.iterdir()))

    def test_sightings_need_a_current_reading(self):
        self.j.pulse()
        self.do("Reed", "join")
        self.do("Reed", "visit", room=voyage.N3)
        def play(choice):
            return self.do("Reed", "participate", choice=choice, text="")["place"]["caption"]
        play("Descend to Subtropical Coral Reef")
        play("Descend to East Pacific Rise Vents")
        first = play("Sample hydrothermal plume")
        self.assertIn("Fictional sighting, slot 0", first)
        self.assertIn("Amber flecks", first)
        self.open()
        self.assertEqual(self.j.view("Reed")["place"]["caption"], first)
        self.now += ocean.SLOT_SECONDS * 75
        self.assertNotIn("sighting", play("Sample hydrothermal plume"))
        self.j.pulse()
        second = play("Sample hydrothermal plume")
        self.assertIn("slot 75", second)
        self.assertNotEqual(first.split("white fan")[1], second.split("white fan")[1])

    def test_source_and_invitation_binding(self):
        with patch.object(ledger, "sources", return_value="different"), self.assertRaises(ValueError):
            self.open()
        data = self.dir / recovery.INVITES
        data.write_text('{"edition":"wrong","tokens":{}}')
        with self.assertRaises(ValueError):
            recovery.invitations(self.dir, self.plan)

    def test_bounded_room_chat_still_replays(self):
        self.do("Moss", "join")
        self.do("Moss", "visit", room=voyage.N3)
        for i in range(36):
            self.do("Moss", "say", text=str(i))
        self.open()
        view = self.j.view("Moss")
        self.assertEqual(self.j.rev, 38)
        self.assertEqual([m["text"] for m in view["place"]["chat"]], [str(i) for i in range(6, 36)])

    def test_storage_check_is_separate_from_rehearsal(self):
        with patch("shutil.disk_usage") as capacity:
            capacity.return_value.free = 10
            with self.assertRaises(ValueError):
                recovery.capacity(Path("/"))
        self.assertEqual(self.j.plan["mode"], "rehearsal")

    def test_garden_during_backup(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Event
        self.do("Moss", "join")
        self.do("Moss", "visit", room=pilot.HOME + "_0002")
        for _ in range(2):
            self.do("Moss", "participate", choice="leave wild", text="")
        before = self.j.view("Moss")
        garden = pilot.office.rooms.garden.Garden
        tend = garden.tend
        start, resume = Event(), Event()

        def pause(*args):
            start.set()
            resume.wait(timeout=3)
            return tend(*args)

        with ThreadPoolExecutor(2) as pool, patch.object(garden, "tend", pause):
            saving = pool.submit(recovery.snapshot, self.dir, self.dest)
            try:
                self.assertTrue(start.wait(timeout=5))
                reading = pool.submit(self.j.view, "Moss")
            finally:
                resume.set()
            saving.result()
            self.assertEqual(before, reading.result())
        self.assertEqual(before, self.j.view("Moss"))

    def test_live_mode_blocks_time_override(self):
        path = self.root / "noservice"
        ledger.make(path, pilot.DEFAULT, BASE, mode="live")
        with self.assertRaises(ValueError):
            ledger.Journal(path, rehearsal_clock=lambda: BASE)

    @unittest.skipUnless(hasattr(os, "fork"), "requires POSIX")
    def test_kill_during_transaction(self):
        # Stop a child after insertion but before the commit. Keep the parent's
        # last acknowledged action and retry the lost request exactly once.
        self.do("Reed", "join")
        key = "before-commit"
        pid = os.fork()
        if pid == 0:
            try:
                with closing(ledger.connect(self.path, "rw")) as db, db:
                    db.execute("BEGIN IMMEDIATE")
                    db.execute("UPDATE plan SET head='interrupted'")
                    db.execute("INSERT INTO receipts VALUES (2,?,?,?,'{}','{}','partial')",
                               (key, BASE, "Moss"))
                    os.kill(os.getpid(), signal.SIGKILL)
            finally:
                os._exit(42)
        self.assertEqual(os.waitpid(pid, 0)[1], signal.SIGKILL)
        # A hot journal may need a writable SQLite connection to roll it back.
        host.recover_sqlite(self.path)
        self.open()
        self.assertEqual(self.j.rev, 1)
        for _ in range(2):
            self.j.act("Moss", 1, key, {"op": "join"})
        self.open()
        self.assertEqual(self.j.rev, 2)


if __name__ == "__main__":
    unittest.main()
