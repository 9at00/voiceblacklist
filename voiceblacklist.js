// @description Mutes, deafens and disconnects the people you pick whenever they join voice in that server / يعطي ميوت ودفن ودسكونكت للي تختارهم إذا دخلوا روم صوتي في السيرفر
// @version 1.0.2
// @author 9at & Claude
// @permissions gateway gateway-send discord-read discord-write
// @platform desktop
// @min-sunbird 2026.12.21

(() => {
  const LIMIT = 10; // requests allowed per WINDOW, over everyone on the list
  const WINDOW = 30000;
  // Drawn as this plugin's own icon with the 9at icon pack on, and as Discord's without it
  const ICON = "res://ic_mana_voice_x";

  const TEXT = {
    ar: {
      add: "حطه في البلاك ليست الصوتي",
      open: "قائمة المبلكين",
      remove: "شيله من البلاك ليست الصوتي",
      added: (name) => `${name} صار في البلاك ليست`,
      waiting: "مو في روم الحين، أول ما يدخل يبدأ",
      failed: (name, action, why) => `ما ضبط (${action}) على ${name}: ${why}`,
      removed: (name) => `${name} انشال من البلاك ليست`,
      noServer: "ما لقيت سيرفر عندك فيه صلاحيات صوتية",
      pickServer: "في أي سيرفر؟",
      denied: (name, action) => `ديسكورد رفض (${action}) على ${name}، تأكد من صلاحياتك`,
      empty: "البلاك ليست فاضي",
      title: "البلاك ليست: اختر شخص عشان تشيله",
      close: "إغلاق",
      mute: "ميوت",
      deaf: "دفن",
      kick: "دسكونكت",
    },
    en: {
      add: "Add to voice blacklist",
      open: "Voice blacklist",
      remove: "Remove from voice blacklist",
      added: (name) => `${name} is on the blacklist`,
      waiting: "Not in voice now, it starts when they join",
      failed: (name, action, why) => `Couldn't ${action} ${name}: ${why}`,
      removed: (name) => `${name} is off the blacklist`,
      noServer: "Found no server where you have voice permissions",
      pickServer: "In which server?",
      denied: (name, action) => `Discord refused to ${action} ${name}, check your permissions`,
      empty: "The blacklist is empty",
      title: "Voice blacklist: pick someone to remove",
      close: "Close",
      mute: "mute",
      deaf: "deafen",
      kick: "disconnect",
    },
  };

  const settings = phoenix.settings.define({
    language: {
      type: "select",
      title: "Language / اللغة",
      description: "Messages and right-click menu / الرسائل وقائمة كلك يمين",
      options: [{ value: "ar", label: "العربية" }, { value: "en", label: "English" }],
      default: "ar",
      onChange: (language) => addMenu(language),
    },
    delay: {
      type: "slider",
      title: "Delay (seconds) / التأخير (ثواني)",
      description: "Wait before each action, from 0.5 to 2 / الانتظار قبل كل حركة، من 0.5 إلى 2",
      min: 0.5,
      max: 2,
      step: 0.1,
      default: 1,
    },
    mute: { type: "switch", title: "Server mute / ميوت", description: "Needs Mute Members / يحتاج صلاحية Mute Members", default: true },
    deaf: { type: "switch", title: "Server deafen / دفن", description: "Needs Deafen Members / يحتاج صلاحية Deafen Members", default: true },
    kick: { type: "switch", title: "Disconnect / دسكونكت", description: "Needs Move Members / يحتاج صلاحية Move Members", default: true },
    show: { type: "button", title: "Show the list / عرض القائمة", onPress: () => showList() },
  });

  const words = () => TEXT[settings.language] ?? TEXT.ar;
  const delay = () => Math.min(2, Math.max(0.5, Number(settings.delay) || 1)) * 1000;
  const keyOf = (guild, user) => `${guild}:${user}`;

  // "guild:user" -> { name, mute, deaf }, where mute and deaf say what this plugin applied
  const listed = phoenix.storage.get("listed") ?? {};
  // Taken off the list, with a mute or deafen of ours still to lift. Discord only allows that in voice
  const lifting = phoenix.storage.get("lifting") ?? {};
  const voice = new Map(); // "guild:user" -> { channel, mute, deaf } for everyone seen in voice
  const names = new Map();
  const myAccounts = new Set(); // Discord can have several signed in, and any of them can be the one in voice
  let myGuild = phoenix.storage.get("myGuild") ?? null; // where I am in voice, kept for when the plugin reloads
  const unheard = new Set([...Object.keys(listed), ...Object.keys(lifting)]); // from last time, no event since
  const denied = new Set(); // "guild:user:action" that Discord refused in their current channel
  const told = new Set(); // refusals already shown
  const running = new Set();
  let recent = [];
  let unloaded = false;

  function save() {
    phoenix.storage.set("listed", listed);
    phoenix.storage.set("lifting", lifting);
  }

  const note = (...what) => phoenix.log.info(what.join(" "));
  phoenix.storage.delete?.("trail"); // test versions kept one

  function allowed() {
    const now = Date.now();
    recent = recent.filter((t) => now - t < WINDOW);
    if (recent.length >= LIMIT) return false;
    recent.push(now);
    return true;
  }

  function forgive(key) {
    for (const action of ["mute", "deaf", "kick"]) denied.delete(`${key}:${action}`);
  }

  // ---- acting ----

  function actionsFor(key) {
    const now = voice.get(key);
    if (!now) return [];
    const actions = [];
    if (listed[key]) {
      if (settings.mute && !now.mute) actions.push({ name: "mute", body: { mute: true } });
      if (settings.deaf && !now.deaf) actions.push({ name: "deaf", body: { deaf: true } });
      if (settings.kick) actions.push({ name: "kick", body: { channel_id: null } });
    } else if (lifting[key]) {
      if (lifting[key].mute && now.mute) actions.push({ name: "mute", body: { mute: false } });
      if (lifting[key].deaf && now.deaf) actions.push({ name: "deaf", body: { deaf: false } });
    }
    return actions.filter((action) => !denied.has(`${key}:${action.name}`));
  }

  // Remembers what we applied, or that it is lifted
  function record(key, { name, body }) {
    if (name === "kick") return;
    const entry = listed[key] ?? lifting[key];
    if (entry) entry[name] = body[name];
    else if (body[name]) lifting[key] = { name: names.get(key), mute: false, deaf: false, [name]: true };
    if (lifting[key] && !lifting[key].mute && !lifting[key].deaf) delete lifting[key];
    save();
  }

  // Someone else undid ours, so a later one is not ours to lift
  function lifted(key, state) {
    const entry = listed[key] ?? lifting[key];
    if (!entry || !((entry.mute && !state.mute) || (entry.deaf && !state.deaf))) return;
    entry.mute = entry.mute && !!state.mute;
    entry.deaf = entry.deaf && !!state.deaf;
    if (lifting[key] && !entry.mute && !entry.deaf) delete lifting[key];
    save();
  }

  async function run(key) {
    if (running.has(key)) return;
    running.add(key);
    try {
      await work(key);
    } catch (err) {
      note(key, "stopped:", err?.message ?? err);
      phoenix.log.error(err);
    } finally {
      running.delete(key);
    }
  }

  async function work(key) {
    const [guild, user] = key.split(":");
    let failures = 0;
    // Done since the last disconnect. Someone who keeps getting unmuted still gets to the next action
    const round = new Set();
    // Waits before every look, so an event during the last wait is still handled
    for (;;) {
      await phoenix.sleep(delay());
      const actions = unloaded ? [] : actionsFor(key);
      if (!actions.length) break;
      let action = actions.find((one) => !round.has(one.name));
      if (!action) {
        round.clear();
        action = actions[0];
      }
      if (!allowed()) {
        await phoenix.sleep(3000);
        continue;
      }

      const before = voice.get(key);
      const after = { ...before, ...action.body };
      // Before the request, so an event that arrives during it wins
      if (action.name === "kick") voice.delete(key);
      else voice.set(key, after);

      let res = null;
      let problem = "";
      try {
        res = await phoenix.discord.patch(`/guilds/${guild}/members/${user}`, action.body);
      } catch (err) {
        problem = String(err?.message ?? err);
      }
      if (res?.ok) {
        note(key, action.name, res.status);
        failures = 0;
        if (action.name === "kick") round.clear();
        else round.add(action.name);
        record(key, action);
        continue;
      }

      let reply = {};
      try {
        reply = res?.json() ?? {};
      } catch {}
      if (!problem) problem = `HTTP ${res.status}${reply.message ? ` ${reply.message}` : ""}`;
      note(key, action.name, problem);
      if (reply.code === 40032 || res?.status === 404) { // not in voice any more, or left the server
        if (voice.get(key) === after) voice.delete(key);
        if (before.guess === "tell") phoenix.ui.toast(`${nameOf(key)}: ${words().waiting}`);
        continue;
      }
      if (action.name === "kick" ? !voice.has(key) : voice.get(key) === after) voice.set(key, before);
      if (res?.status === 403) {
        denied.add(`${key}:${action.name}`);
        if (!told.has(`${key}:${action.name}`)) phoenix.ui.toast(words().denied(nameOf(key), words()[action.name]));
        told.add(`${key}:${action.name}`);
        continue;
      }
      if (++failures === 3) { // the next voice event tries again
        phoenix.ui.toast(words().failed(nameOf(key), words()[action.name], problem));
        break;
      }
      await phoenix.sleep(Math.min(60, Math.max(3, Number(reply.retry_after) || 0)) * 1000);
    }
  }

  const check = (key) => {
    if (!unloaded && actionsFor(key).length) run(key);
  };

  // ---- the list ----

  // With the server, since each entry only counts in one
  const labelOf = (key) => nameOf(key) + (listed[key]?.server ? ` (${listed[key].server})` : "");
  const nameOf = (key) => listed[key]?.name ?? lifting[key]?.name ?? names.get(key) ?? key.split(":")[1];

  const get = (path) => phoenix.discord.get(path).then((res) => (res.ok ? res.json() : null)).catch(() => null);

  // Events only tell about people who joined after the plugin started. For the others, act as if
  // they are in voice: Discord answers when they are not.
  function guess(key, tell) {
    if (voice.has(key)) return;
    const on = !listed[key]; // to lift ours, take it as still on
    voice.set(key, { channel: null, mute: on, deaf: on, guess: tell ? "tell" : "quiet" });
  }

  async function add(guild, user) {
    const key = keyOf(guild, user);
    forgive(key);
    for (const action of ["mute", "deaf", "kick"]) told.delete(`${key}:${action}`);
    listed[key] = { mute: false, deaf: false, ...lifting[key], name: names.get(key) ?? lifting[key]?.name };
    delete lifting[key];
    save();

    if (!listed[key].name) {
      const member = await get(`/guilds/${guild}/members/${user}`);
      const name = member?.nick || member?.user?.global_name || member?.user?.username;
      if (name && listed[key]) {
        listed[key].name = name;
        save();
      }
    }
    if (listed[key] && !listed[key].server) {
      const server = (await get(`/guilds/${guild}`))?.name;
      if (server && listed[key]) {
        listed[key].server = server;
        save();
      }
    }
    note(key, "added,", voice.has(key) ? "in voice" : "voice unknown");
    if (listed[key]) phoenix.ui.toast(words().added(labelOf(key)));
    guess(key, true);
    check(key);
  }

  function remove(key) {
    const entry = listed[key];
    if (!entry) return;
    const name = nameOf(key);
    delete listed[key];
    if (entry.mute || entry.deaf) lifting[key] = entry;
    save();
    phoenix.ui.toast(words().removed(name));
    if (lifting[key]) guess(key, false);
    check(key);
  }

  async function showList() {
    const keys = Object.keys(listed);
    if (!keys.length) return phoenix.ui.toast(words().empty);
    const picked = await phoenix.ui.choose({
      title: words().title, // no message: with one, Sunbird shows three buttons at most
      options: [...keys.map(labelOf), words().close],
    });
    if (keys[picked]) remove(keys[picked]);
  }

  // ---- menu ----

  // The server to use for someone. The menu never says it, and the open server may not be the one
  // they are talking in, so where they are in voice comes first.
  async function findGuild(ctx) {
    const theirs = [...voice.keys()].filter((key) => key.endsWith(`:${ctx.id}`)).map((key) => key.split(":")[0]);
    const maybe = [ctx.guildId, phoenix.here().guildId, myGuild].filter(Boolean);
    if (theirs.length) return maybe.find((guild) => theirs.includes(guild)) ?? theirs[0];
    const guilds = [...new Set(maybe)];
    if (guilds.length === 1) return guilds[0];
    return askGuild(guilds);
  }

  const VOICE_POWERS = (1 << 3) | (1 << 22) | (1 << 23) | (1 << 24); // admin, mute, deafen, move
  // The low 25 bits of a permission number, which comes as text because it can outgrow a JS number
  const lowBits = (digits) => [...String(digits ?? 0)].reduce((rest, digit) => (rest * 10 + Number(digit)) % 2 ** 25, 0);

  // Asks among `only`, or among every server when it is empty
  async function askGuild(only) {
    const all = (await get("/users/@me/guilds")) ?? [];
    const guilds = all.filter((guild) => only.length ? only.includes(guild.id) : guild.owner || lowBits(guild.permissions) & VOICE_POWERS);
    if (!guilds.length) {
      phoenix.ui.toast(words().noServer);
      return null;
    }
    const picked = await phoenix.ui.choose({
      title: words().pickServer,
      options: [...guilds.map((guild) => guild.name), words().close],
    });
    return guilds[picked]?.id ?? null;
  }

  const entriesOf = (ctx) => Object.keys(listed).filter((key) => key.endsWith(`:${ctx.id}`));

  const voiceChannels = new Set();

  // The menu doesn't say what kind of channel it is on, so read them from Discord's cache
  async function loadChannels() {
    const found = await phoenix.stores.sql(
      "SELECT ltrim(substr(k, instr(k, ':') + 1), '0') AS id FROM channels WHERE json_extract(CAST(v AS TEXT), '$.type') IN (2, 13)");
    for (const { id } of found) voiceChannels.add(String(id));
  }
  const refreshChannels = () => loadChannels().catch((err) => note("channels:", err?.message ?? err));

  let rows = [];
  function addMenu(language) {
    for (const drop of rows) drop?.();
    const { add: addLabel, remove: removeLabel, open: openLabel } = TEXT[language] ?? TEXT.ar;
    rows = [
      phoenix.ui.addMenuAction?.({
        target: "user",
        label: addLabel,
        icon: ICON,
        danger: true,
        visible: (ctx) => ctx.id !== phoenix.here().userId && !entriesOf(ctx).length,
        onPress: async (ctx) => {
          const guild = await findGuild(ctx);
          if (guild) add(guild, ctx.id);
        },
      }),
      phoenix.ui.addMenuAction?.({
        target: "user",
        label: removeLabel,
        icon: ICON,
        visible: (ctx) => entriesOf(ctx).length > 0,
        onPress: (ctx) => entriesOf(ctx).forEach(remove),
      }),
      phoenix.ui.addMenuAction?.({
        target: "channel",
        label: openLabel,
        icon: ICON,
        place: { side: "after", row: "copy-link" },
        // Without the cache, better on every channel than on none
        visible: (ctx) => !voiceChannels.size || voiceChannels.has(ctx.id),
        onPress: () => showList(),
      }),
    ];
  }
  addMenu(settings.language);
  refreshChannels();

  // ---- events ----

  // Reads voice states wherever an event carries them: one, a list, or in servers
  function read(data, guild) {
    if (Array.isArray(data)) return data.forEach((one) => read(one, guild));
    if (!data) return;
    if (data.guilds) read(data.guilds);
    guild = data.guild_id ?? (data.user_id ? null : data.id) ?? guild;
    if (data.voice_states) read(data.voice_states, guild);
    if (data.user_id && guild) readState(data, guild);
  }

  function readState(state, guild) {
    const user = state.user_id;
    const key = keyOf(guild, user);
    unheard.delete(key);
    const name = state.member?.nick || state.member?.user?.global_name || state.member?.user?.username;
    if (name) names.set(key, name);
    if (myAccounts.has(user) || user === phoenix.here().userId) {
      if (state.channel_id) setMyGuild(guild);
      else if (myGuild === guild) setMyGuild(null);
    }
    if (state.channel_id) {
      // Permissions can differ by channel, so a new one gets a new try
      const before = voice.get(key);
      if (before?.channel && before.channel !== state.channel_id) forgive(key);
      if (voiceChannels.size) voiceChannels.add(state.channel_id);
      voice.set(key, { channel: state.channel_id, mute: !!state.mute, deaf: !!state.deaf });
      lifted(key, state);
    } else {
      voice.delete(key);
      forgive(key);
    }
    check(key);
  }

  function setMyGuild(guild) {
    if (guild === myGuild) return;
    myGuild = guild;
    phoenix.storage.set("myGuild", guild);
  }

  const on = (name, handler) => {
    const event = phoenix.gateway[name];
    if (event) phoenix.on(event, handler);
    else phoenix.log.warn(`no ${name} event in this build`);
  };
  on("ready", (data) => data.user?.id && myAccounts.add(data.user.id));
  on("readySupplemental", (data) => read(data));
  on("guildCreate", (data) => read(data));
  on("voiceStateUpdate", (data) => read(data));
  on("voiceStateUpdateBatch", (data) => read(data));
  on("passiveUpdateV2", (data) => {
    read(data.updated_voice_states, data.guild_id);
    data.removed_voice_states?.forEach((user) => voice.delete(keyOf(data.guild_id, user)));
  });

  // Sent by whichever account joins or leaves, before any event says so
  phoenix.gateway.onSend(4, (state) => {
    if (state.channel_id) setMyGuild(state.guild_id ?? null);
  });

  // Whoever was in voice before the plugin started
  async function start() {
    await phoenix.sleep(8000);
    refreshChannels(); // the cache may have been filling when the plugin loaded
    for (const key of unheard) {
      if (unloaded) return;
      if (!listed[key] && !lifting[key]) continue;
      guess(key, false);
      check(key);
    }
  }
  start().catch((err) => note("start:", err?.message ?? err));

  phoenix.onAccountSwitch?.((user) => {
    if (user) myAccounts.add(user);
    refreshChannels();
    denied.clear(); // the other account may be allowed to
  });
  phoenix.onUnload(() => {
    unloaded = true;
  });
})();
