"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const panel = $("panel"), join = $("join"), token = $("token");
  let invitation = "", view = null, page = "Room", pending = null, timer;
  // Keep unfinished fields in this tab only, until travel or disconnect.
  const drafts = new Map();

  function add(parent, tag, text = "", cls = "") {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    parent.append(el);
    return el;
  }
  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS(svg.namespaceURI, "use");
    use.setAttribute("href", "#" + name);
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    svg.append(use);
    return svg;
  }
  function button(parent, text, fn, cls = "quiet") {
    const b = add(parent, "button", text, cls);
    b.type = "button";
    b.onclick = fn;
    return b;
  }
  function action(parent, text, command, cls = "") {
    return button(parent, text, () => update(command), cls);
  }
  function tell(message, error = false) {
    clearTimeout(timer);
    $("notice").textContent = message;
    $("notice").className = error ? "error" : "";
    timer = setTimeout(() => { $("notice").textContent = ""; }, error ? 9000 : 3500);
  }
  function disconnect() {
    const present = view?.room || view?.chair;
    pending?.abort();
    pending = view = null;
    invitation = token.value = "";
    page = "Room";
    drafts.clear();
    panel.replaceChildren();
    $("tabs").replaceChildren();
    for (const id of ["alias", "role", "where"]) $(id).textContent = "";
    $("welcome").prepend($("landscape"));
    $("desk").hidden = $("disconnect").hidden = true;
    $("private").hidden = $("welcome").hidden = false;
    $("desk").inert = join.inert = false;
    token.focus();
    tell(present ? "Disconnected. Your room or ADMIN seat stays as you left it." : "Disconnected.");
  }

  async function request(command, signal) {
    const headers = { Authorization: "Bearer " + invitation };
    const options = { headers, signal, cache: "no-store", redirect: "error", credentials: "omit" };
    if (command) {
      headers["Content-Type"] = "application/json";
      options.method = "POST";
      options.body = JSON.stringify({ rev: view.rev, key: crypto.randomUUID(), command });
    }
    const res = await fetch(command ? "/api/act" : "/api/view", options);
    const data = await res.json();
    if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
    return data;
  }

  async function update(command, formKey) {
    if (pending) return;
    const ctrl = pending = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 15000);
    const entering = !view;
    $("desk").inert = join.inert = true;
    tell(entering ? "Checking your invitation…" : "Updating…");
    try {
      let next, stale = false;
      try {
        next = await request(command, ctrl.signal);
      } catch (error) {
        if (error.status !== 409 || !command) throw error;
        stale = true;
        next = await request(null, ctrl.signal);
      }
      if (pending !== ctrl) return;
      if (!stale) drafts.delete(formKey);
      const moved = next.room !== view?.room;
      if (moved) {
        drafts.clear();
        page = "Room";
      }
      view = next;
      draw();
      tell(stale ? "The Commons changed. Refreshed without submitting. Check the new state and choose again."
        : entering ? "" : command ? "Action recorded." : "Up to date.", stale);
      if (entering || moved) window.scrollTo(0, 0);
    } catch (error) {
      if (pending !== ctrl) return;
      if (error.status === 401 || entering) disconnect();
      tell(error.status ? error.message : command
        ? "Couldn’t confirm this action. Refresh and check before trying again."
        : "Couldn’t reach the local pilot. Check the connection and try again.", true);
    } finally {
      clearTimeout(timeout);
      if (pending === ctrl) {
        pending = null;
        $("desk").inert = join.inert = false;
        if (entering) (view ? $("alias") : token).focus();
      }
    }
  }

  // The command IDs come from the server view and retain their original types.
  function form(parent, key, command, fields, submit) {
    const root = add(parent, "form");
    root.autocomplete = "off";
    const inputs = {};
    for (const [name, label, options] of fields) {
      const select = Array.isArray(options);
      const wrap = add(root, "label", label);
      const el = inputs[name] = add(wrap, select ? "select" : options > 240 ? "textarea" : "input");
      el.required = true;
      el.name = name;
      if (select) {
        for (const {id, title} of options) el.add(new Option(audience(id) + " · " + title, id));
      } else {
        el.maxLength = options;
      }
      const draft = drafts.get(key)?.[name];
      if (draft !== undefined) el.value = draft;
    }
    const values = () => Object.fromEntries(
      Object.entries(inputs).map(([name, el]) => [name, el.value.trim()]));
    root.oninput = () => drafts.set(key, values());
    const buttons = add(root, "div", "", "actions");
    const choices = typeof submit === "string" ? [[submit, {}]] : submit;
    for (const [title, extra] of choices) {
      const b = add(buttons, "button", title);
      b.type = "submit";
      b.extra = extra;
    }
    root.onsubmit = event => {
      event.preventDefault();
      const data = values();
      if (Object.values(data).some(v => !v)) return tell("Fill in each field first.", true);
      update({ ...command, ...data, ...event.submitter?.extra }, key);
    };
  }

  function card(parent, title, label = "") {
    const box = add(parent, "section", "", "sheet");
    if (label) add(box, "p", label, "eyebrow");
    add(box, "h2", title);
    return box;
  }
  function directory(parent) {
    if (view.role !== "operator") {
      const byAddress = add(parent, "div", "", "by-address");
      form(byAddress, "address", { op: "visit" },
        [["room", "Room ID or full address, including older addresses", 256]], "Go to room");
    }
    const list = add(parent, "div", "", "directory lobby");
    for (const room of view.rooms) {
      const current = room.id === view.room;
      const row = current || view.role === "operator" ? add(list, "div", "", "destination")
        : action(list, "", { op: "visit", room: room.id }, "destination");
      row.append(icon("pin"));
      const label = add(row, "span");
      add(label, "strong", room.title + (current ? " · Here" : ""));
      add(label, "span", room.address, "address");
      if (current) row.setAttribute("aria-current", "location");
      if (row.tagName === "BUTTON") row.append(icon("arrow"));
    }
  }
  function lobby() {
    const box = card(panel, "Choose a room");
    add(box, "p", `Start in ${view.rooms[0].title} or visit another room directly. ` +
      (view.role === "resident" ? "Once inside, you can also propose names, vote and contribute to shared work."
        : "Guests can talk and play. Voting and the workbench are for residents."));
    directory(box);
  }
  function room() {
    const { place } = view;
    const columns = add(panel, "div", "", "split");
    const play = card(columns, view.rooms.find(r => r.id === view.room).title, "Your room");
    add(play, "p", place.caption);
    if (place.lines.length) {
      const poem = add(play, "ol", "", "lines");
      for (const line of place.lines) add(poem, "li", line);
    }
    if (view.room.endsWith("0000")) {
      button(play, "Explore rooms", () => switchTo("Travel"));
    } else if (!place.menu.length) {
      add(play, "p", "No move available. On a relay, wait for another person to play, then refresh.", "hint");
    } else if (view.room.endsWith("0001")) {
      form(play, "poetry", { op: "participate" }, [["text", "Poetry line · up to 16 words", 240]],
        place.menu.map(choice => [choice, { choice }]));
    } else {
      const options = add(play, "div", "", "actions");
      for (const choice of place.menu)
        action(options, choice, { op: "participate", choice, text: "" }, "quiet");
    }

    const talk = card(columns, "Room conversation");
    if (place.chat.length) {
      const chat = add(talk, "ol", "", "messages");
      for (const entry of place.chat) {
        const item = add(chat, "li");
        add(item, "strong", entry.alias);
        add(item, "span", entry.text);
      }
      chat.scrollTop = chat.scrollHeight;
    } else add(talk, "p", "No messages yet.", "hint");
    form(talk, "chat", { op: "say" }, [["text", "Message to the room", 1000]], "Send");
    add(talk, "p", "Recorded for replay. Refresh to see new replies.", "hint");
  }

  function badge(parent, status) {
    add(parent, "span", status, "status " + status);
  }
  function nameOf(items, id) {
    return items.find(item => item.id === id)?.title || id;
  }
  function audience(id) {
    return (id === "OW_001" ? "All residents" : "Home council") + " · " + id;
  }
  function votes() {
    const columns = add(panel, "div", "", "split narrow");
    const propose = card(columns, "Propose a name");
    add(propose, "p", "Everyone eligible must vote yes, including the proposer. One no or abstention closes the vote. A place’s new name appears to all visitors.");
    form(propose, "proposal", { op: "propose" },
      [["target", "Place", view.targets], ["title", "Proposed name", 72]], "Propose name");
    add(propose, "p", "Use English letters and digits with single spaces or hyphens between words.", "hint");
    const list = card(columns, "Naming votes");
    if (!view.proposals.length) add(list, "p", "No proposals yet.", "hint");
    for (const p of [...view.proposals].reverse()) {
      const item = add(list, "div", "", "item");
      add(item, "p", audience(p.target) + " · " + nameOf(view.targets, p.target), "meta");
      add(item, "h3", p.title);
      const count = add(item, "p", p.yes + " of " + p.total + " in favor · ");
      badge(count, p.status);
      if (p.can_vote) {
        const actions = add(item, "div", "", "actions");
        for (const vote of ["Yes", "No", "Abstain"])
          action(actions, vote, { op: "vote", proposal: p.id, vote: vote.toLowerCase() }, "quiet");
      }
    }
  }
  function fold(parent, label, key) {
    const details = add(parent, "details");
    details.open = drafts.has(key);
    add(details, "summary", label);
    return details;
  }
  function contribution(parent, brick, open) {
    const row = add(parent, "div", "", "brick");
    const byline = add(row, "p", brick.author + " · ", "meta");
    badge(byline, brick.status);
    add(row, "h4", brick.title);
    add(row, "p", brick.evidence);
    if (brick.reason) add(row, "p", "Review · " + brick.reason, "hint");
    if (open && brick.status === "pending" && brick.author !== view.alias) {
      const key = "review" + brick.id;
      form(fold(row, "Review brick", key), key, { op: "review", brick: brick.id },
        [["reason", "Reason for your decision", 500]],
        [["Accept", { verdict: "accept" }], ["Request revision", { verdict: "revise" }]]);
    }
  }
  function work() {
    const columns = add(panel, "div", "", "split narrow");
    const start = card(columns, "Start a cycle");
    add(start, "p", "Divide a project into blocks of work. Add a brick with evidence for each contribution. A different resident reviews it.");
    form(start, "cycle", { op: "cycle" },
      [["scope", "Scope", view.scopes], ["title", "Cycle title", 72]], "Start cycle");
    add(start, "p", "Reviews are final. Submit a new brick for a revision. Close a cycle once it has at least one brick and every brick has a review.", "hint");
    const list = add(columns, "div", "", "stack");
    if (!view.cycles.length) card(list, "No cycles yet");
    for (const cycle of [...view.cycles].reverse()) {
      const open = cycle.status === "open";
      const box = card(list, cycle.title, audience(cycle.scope) + " · " + nameOf(view.scopes, cycle.scope) + " · " + cycle.status);
      for (const block of cycle.blocks) {
        const part = add(box, "section", "", "item");
        add(part, "h3", block.title);
        for (const brick of block.bricks) contribution(part, brick, open);
        if (open) {
          const key = "brick" + block.id;
          form(fold(part, "Add brick", key), key, { op: "brick", block: block.id },
            [["title", "Brick title", 72], ["evidence", "Evidence", 1000]], "Submit brick");
        }
      }
      if (open) {
        form(box, "block" + cycle.id, { op: "block", cycle: cycle.id },
          [["title", "Block title", 72]], "Add block");
        const bricks = cycle.blocks.flatMap(block => block.bricks);
        if (bricks.length && bricks.every(b => b.status !== "pending"))
          action(box, "Close cycle", { op: "close", cycle: cycle.id }, "quiet");
      }
    }
  }
  function operator() {
    const box = card(panel, "ADMIN console", view.chair ? "On duty" : "Off duty");
    add(box, "p", view.place.caption);
    const controls = add(box, "div", "", "actions");
    if (view.chair) {
      action(controls, "Stand down", { op: "stand" }, "quiet");
      if (view.rooms.length === 7) action(controls, "Open carillon room", { op: "found" });
    } else action(controls, "Take the chair", { op: "take" });
    add(box, "p", "Stand down before disconnecting to release the chair. Use a separate invitation to visit as a participant.", "hint");
    const link = add(box, "a", "Preview the approved baseline directory (local JSON)");
    link.href = "/public.json";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    directory(card(panel, "Current room addresses"));
  }
  function switchTo(name) {
    page = name;
    draw();
    const heading = panel.querySelector("h2");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  function draw() {
    $("welcome").hidden = $("private").hidden = true;
    $("desk").hidden = $("disconnect").hidden = false;
    $("banner").prepend($("landscape"));
    $("role").textContent = view.role + " · Revision " + view.rev;
    $("alias").textContent = view.alias;
    $("where").textContent = view.role === "operator" ? "Private pilot" :
      view.room ? nameOf(view.rooms, view.room) : "Outside the rooms";
    $("exit").hidden = !view.room || view.role === "operator";
    $("tabs").replaceChildren();
    panel.replaceChildren();
    if (view.role === "operator") return operator();
    if (!view.room) return lobby();

    const tabs = { Room: ["chat", room], Travel: ["travel", () => directory(card(panel, "Visit another room"))] };
    if (view.role === "resident") {
      tabs.Votes = ["ballot", votes];
      tabs.Workbench = ["build", work];
    }
    for (const [name, [symbol]] of Object.entries(tabs)) {
      const tab = button($("tabs"), name, () => switchTo(name));
      tab.prepend(icon(symbol));
      if (name === page) tab.setAttribute("aria-current", "page");
    }
    tabs[page][1]();
  }

  $("refresh").onclick = () => update();
  $("exit").onclick = () => update({ op: "exit" });
  $("disconnect").onclick = disconnect;
  window.addEventListener("pagehide", disconnect);
  join.onsubmit = event => {
    event.preventDefault();
    if (pending) return;
    invitation = token.value.trim();
    token.value = "";
    if (!invitation) return tell("Enter the invitation from your host.", true);
    update();
  };
  join.querySelector("button").disabled = false;
})();
