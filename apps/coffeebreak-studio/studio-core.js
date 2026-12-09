// Coffeebreak Studio core: free public music Spaces on Hugging Face.
// ACE-Step is open-source by ACE Studio & StepFun. Coffeebreak did not make the model.
// ZeroGPU time is one shared allowance for every Space, not a fresh allowance each.
// Jam and DiffRhythm 2 answered with audio on 9 Dec 2026. The 1.5 Spaces are in the
// pool too: each asks for about 180 seconds, so they run when that much allowance is free.
// A full queue is not the same as the allowance being used up.
export const QUOTA_RECHECK_MS = 15 * 60 * 1000;
export const QUEUE_BACKOFF_MS = [15000, 30000, 60000];

export const BACKENDS = [
  { id: "victor/ace-step-jam", name: "ACE-Step Jam", kind: "jam" },
  { id: "ASLP-lab/DiffRhythm2", name: "DiffRhythm 2", kind: "rhythm2" },
  { id: "ACE-Step/Ace-Step-v1.5", name: "ACE-Step 1.5", kind: "v15" },
  { id: "Kansasfan/Ace-Step-v1.5", name: "ACE-Step 1.5 (Kansasfan)", kind: "v15" },
  { id: "Blursed/Ace-Step-v1.5", name: "ACE-Step 1.5 (Blursed)", kind: "v15" }
];

export function isQueueFullError(msg) {
  const text = String(msg || "");
  if (/quota|zerogpu/i.test(text)) return false;
  return /queue (is )?full|queue full|too busy|application is busy|no slots available/i.test(text);
}

export function isQuotaError(msg) {
  if (isQueueFullError(msg)) return false;
  return /zerogpu|quota|runs limit|exceeded your|rate limit|too many requests|\b429\b/i.test(String(msg || ""));
}

export function classifyEngineError(msg) {
  if (isQueueFullError(msg)) return "queue";
  if (/larger than the maximum allowed/i.test(String(msg || ""))) return "unsupported";
  if (isQuotaError(msg)) return "quota";
  return "other";
}

export function parseRetryDelayMs(msg) {
  const match = String(msg || "").match(/try again in\s+(\d+):(\d+):(\d+)/i);
  if (!match) return null;
  return ((Number(match[1]) * 60 + Number(match[2])) * 60 + Number(match[3])) * 1000;
}

export function planEngineWait(kind, msg, now, attempt) {
  const at = now || Date.now();
  if (kind === "quota") {
    const serverMs = parseRetryDelayMs(msg);
    return { until: at + QUOTA_RECHECK_MS, displayAt: serverMs ? at + serverMs : at + QUOTA_RECHECK_MS, kind: "quota" };
  }
  if (kind === "queue") {
    const wait = QUEUE_BACKOFF_MS[Math.min(Math.max(0, attempt || 0), QUEUE_BACKOFF_MS.length - 1)];
    return { until: at + wait, displayAt: at + wait, kind: "queue" };
  }
  return { until: at + 60 * 1000, displayAt: at + 60 * 1000, kind: kind || "other" };
}

export function formatResume(ts, now) {
  if (!ts) return "15 minutes";
  const when = new Date(ts);
  const far = ts - (now || Date.now()) > 12 * 60 * 60 * 1000;
  return when.toLocaleString([], far
    ? { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }
    : { hour: "numeric", minute: "2-digit" });
}

export function workingStatus(name) {
  return "Working. " + name + " is writing your song.";
}

export function busyStatus(name) {
  return "Busy (retrying). " + name + "'s queue is full. Trying the next Space.";
}

export function allowanceStatus(whenLabel) {
  return "Allowance used up (resumes about " + whenLabel + ").";
}

function findAudio(x, depth) {
  depth = depth || 0;
  if (x == null || depth > 6) return null;
  if (typeof x === "string") {
    if (/^data:audio\//.test(x)) return x;
    if (/^https?:\/\//.test(x) && /\.(mp3|wav|flac|ogg|m4a)(\?|$)/i.test(x)) return x;
    return null;
  }
  if (Array.isArray(x)) {
    for (const y of x) { const r = findAudio(y, depth + 1); if (r) return r; }
    return null;
  }
  if (typeof x === "object") {
    if (x.url && /\.(mp3|wav|flac|ogg|m4a)/i.test(x.url + (x.path || "") + (x.orig_name || ""))) return x.url;
    if (x.value) { const r = findAudio(x.value, depth + 1); if (r) return r; }
    for (const k of Object.keys(x)) { const r = findAudio(x[k], depth + 1); if (r) return r; }
  }
  return null;
}
export { findAudio };

export function clearVocalStyle(style, lyrics) {
  const text = String(lyrics || "").trim();
  const instrumental = /^\[instrumental\]$/i.test(text) || (!text && /\binstrumental\b/i.test(style || ""));
  if (instrumental) return String(style || "");
  const tag = "clear lead vocal, intelligible words, vocal in front of the mix, dry studio vocal";
  const base = String(style || "").replace(/[,\s]+$/, "");
  if (/clear lead vocal/i.test(base)) return base.slice(0, 500);
  return ((base ? base + ", " : "") + tag).slice(0, 500);
}

export function buildV15Args(params, song) {
  const modelParam = (params || []).find(function (p) { return p.parameter_name === "selected_model"; });
  const model = (modelParam && modelParam.parameter_default) || "acestep-v15-xl-turbo";
  const turbo = /turbo/i.test(model);
  const over = {
    "prompt": clearVocalStyle(song.style, song.lyrics),
    "lyrics": song.lyrics,
    "vocal language": song.lang || "en",
    "audio duration (seconds)": song.duration,
    "audio format": "mp3",
    "batch size": 1,
    "samples per generation": 1
  };
  return params.map(function (p) {
    const label = String(p.label || "").toLowerCase();
    if (p.parameter_name === "generation_mode") return "custom";
    if (p.parameter_name === "selected_model") return p.parameter_default || "acestep-v15-xl-turbo";
    if (p.parameter_name === "shift" || label === "shift") return turbo ? 3 : (p.parameter_has_default ? p.parameter_default : 1);
    if (Object.prototype.hasOwnProperty.call(over, label)) return over[label];
    if (p.parameter_has_default) return p.parameter_default;
    const t = p.python_type && p.python_type.type;
    if (t === "str") return "";
    if (t === "int" || t === "float" || t === "number") return 0;
    return null;
  });
}

function textOf(data) {
  if (!Array.isArray(data)) return "";
  return data.filter(function (d) { return typeof d === "string"; }).join(" \n").trim();
}

// Run one backend. onStatus(text) gets friendly progress messages.
export async function runBackend(Client, backend, song, onStatus, token) {
  const opts = { events: ["data", "status"] };
  if (token) opts.token = token;
  onStatus(workingStatus(backend.name));
  const app = await Client.connect(backend.id, opts);
  const sung = Object.assign({}, song, { style: clearVocalStyle(song.style, song.lyrics) });
  let endpoint, args;
  if (backend.kind === "v15") {
    const api = await app.view_api();
    const ep = api.named_endpoints["/generation_wrapper"];
    if (!ep) throw new Error("This music engine changed its menu. Trying another one.");
    endpoint = "/generation_wrapper";
    args = buildV15Args(ep.parameters, sung);
  } else if (backend.kind === "rhythm2") {
    endpoint = "/infer_music";
    args = [song.lyrics, null, null, sung.style, 0, true, 16, 1.3, "mp3", "euler"];
  } else {
    endpoint = "/generate";
    /* infer_step 8 is the turbo setting. The prompt asks for a vocal that sits in front. */
    args = [sung.style, song.lyrics, song.duration, 8, 7.0, -1, "", 0.8];
  }
  const job = app.submit(endpoint, args);
  let data = null;
  for await (const msg of job) {
    if (msg.type === "status") {
      if (msg.stage === "error") throw new Error(msg.message || "The music engine reported an error.");
      if (msg.queue && typeof msg.position === "number") {
        onStatus("You're number " + (msg.position + 1) + " in the free queue" + (msg.eta ? " (about " + Math.round(msg.eta) + "s)" : "") + ". Hang tight!");
      } else if (msg.stage === "pending" || msg.stage === "generating") {
        onStatus("Writing your song with vocals... this usually takes 30 seconds to 2 minutes.");
      }
    } else if (msg.type === "data") {
      data = msg.data;
      break;
    }
  }
  const url = findAudio(data);
  if (!url) {
    const t = textOf(data);
    throw new Error(t || "The music engine finished but sent back no song.");
  }
  return { url: url, backend: backend.name, info: textOf(data).slice(0, 400) };
}

function wait(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function rotated(list, cursor) {
  const start = ((cursor || 0) % list.length + list.length) % list.length;
  return list.slice(start).concat(list.slice(0, start));
}

// Try the pool in rotation. A quota or a full queue on one Space moves to the next.
// Quota is re-checked about every 15 minutes. A full queue waits, then retries once.
export async function makeSong(Client, song, onStatus, token, backends, pool) {
  const list = backends || BACKENDS;
  const state = pool || { cursor: 0, blocks: {} };
  if (!state.blocks) state.blocks = {};
  const sleep = state.sleep || wait;
  const errors = [];
  let queueRetry = false;
  while (true) {
    const now = Date.now();
    const order = rotated(list, state.cursor);
    let attempted = false;
    for (let i = 0; i < order.length; i++) {
      const backend = order[i];
      const block = state.blocks[backend.id];
      if (block && block.until > Date.now()) continue;
      attempted = true;
      try {
        const result = await runBackend(Client, backend, song, onStatus, token);
        const index = list.findIndex(function (item) { return item.id === backend.id; });
        state.cursor = (index + 1) % list.length;
        result.backendId = backend.id;
        result.pool = state;
        return result;
      } catch (e) {
        const message = (e && (e.message || e.toString())) || String(e);
        errors.push(backend.name + ": " + message);
        const kind = classifyEngineError(message);
        if (kind === "quota" || kind === "queue" || kind === "unsupported") {
          const previous = state.blocks[backend.id];
          const plan = planEngineWait(kind === "unsupported" ? "other" : kind, message, Date.now(), previous && previous.tries);
          state.blocks[backend.id] = {
            until: plan.until,
            displayAt: plan.displayAt,
            kind: kind === "unsupported" ? "unsupported" : plan.kind,
            tries: ((previous && previous.tries) || 0) + 1,
            message: message
          };
          if (kind === "queue") onStatus(busyStatus(backend.name));
          else if (kind === "quota") onStatus(allowanceStatus(formatResume(plan.displayAt, Date.now())) + " Trying the next Space.");
          else onStatus(backend.name + " cannot run on the free allowance. Trying the next Space.");
          continue;
        }
        onStatus(backend.name + " is busy or resting. Trying the next free engine...");
      }
    }
    const blocks = Object.keys(state.blocks).map(function (id) { return state.blocks[id]; });
    const queueBlocks = blocks.filter(function (block) { return block.kind === "queue" && block.until > Date.now(); });
    const quotaBlocks = blocks.filter(function (block) { return block.kind === "quota" && block.until > Date.now(); });
    const soonestQueue = queueBlocks.reduce(function (min, block) { return Math.min(min, block.until); }, Infinity);
    if (!queueRetry && queueBlocks.length && soonestQueue - Date.now() <= 60000) {
      queueRetry = true;
      const delay = Math.max(0, soonestQueue - Date.now());
      onStatus("Busy (retrying). Waiting " + Math.max(1, Math.ceil(delay / 1000)) + " seconds, then trying the free Spaces again.");
      await sleep(delay);
      continue;
    }
    const displayAt = quotaBlocks.reduce(function (max, block) { return Math.max(max, block.displayAt || block.until); }, now);
    const quotaCoversPool = quotaBlocks.length >= list.length || (!attempted && quotaBlocks.length > 0 && queueBlocks.length === 0);
    const err = new Error(quotaCoversPool
      ? allowanceStatus(formatResume(displayAt, now))
      : "All free music engines are busy right now.");
    err.all = errors;
    err.pool = state;
    if (quotaCoversPool) {
      err.quota = true;
      err.displayAt = displayAt;
      err.resumeAt = now + QUOTA_RECHECK_MS;
    } else {
      err.busy = true;
      err.resumeAt = queueBlocks.length ? soonestQueue : now + QUEUE_BACKOFF_MS[0];
    }
    throw err;
  }
}
