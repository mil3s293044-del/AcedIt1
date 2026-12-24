// A student cannot give themselves XP, credits or Premium, and nobody signed
// out can spend the AI budget.
//
// Both were open for as long as the app has existed, and neither shows on a
// screen: an unguarded column renders exactly like a guarded one, and a route
// with no sign-in answers signed-in students perfectly. So the server is parsed
// for the check, and the migration for the list. The migration's own behaviour
// was run against a real Postgres when it was written; this holds its lists to
// the code that writes the columns.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { expiredPatch } from "./accountExpiry.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
// Block comments only where one OPENS a line: `/^\/api\/.*/` is a regex literal
// carrying the same two characters, and stripping from it ate half the server.
const strip = (s) => s.replace(/^[ \t]*\{?\/\*[\s\S]*?\*\/\}?/gm, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
const SERVER = strip(read("server.mjs"));
const SQL = read("supabase/migrations/0045_lock_account_columns.sql").replace(/--[^\n]*/g, "");

let passed = 0;
let failed = 0;
const check = (name, fn) => {
    try { fn(); passed++; } catch (e) { failed++; console.error(`FAIL ${name}\n  ${e.message}`); }
};

// ── a lapsed plan ───────────────────────────────────────────────────────────

const NOW = new Date("2026-06-10T00:00:00Z");
check("a lapsed subscription ends, and a live one is left alone", () => {
    const p = { subscription_tier: "premium", subscription_expires_at: "2026-06-09T00:00:00Z" };
    const out = expiredPatch(p, NOW);
    assert.equal(out.subscription_tier, "free");
    assert.equal(out.user_role, "free_user");
    assert.equal(expiredPatch({ ...p, subscription_expires_at: "2026-06-11T00:00:00Z" }, NOW), null);
    assert.equal(expiredPatch({ ...p, subscription_expires_at: null }, NOW), null, "no end date is not an ended plan");
    assert.equal(expiredPatch({ ...p, subscription_tier: "free" }, NOW), null);
    assert.equal(expiredPatch(null, NOW), null);
});
check("a lapsed trial ends, and a running one does not", () => {
    const p = { subscription_tier: "free", trial_active: true, trial_ends_at: "2026-06-09T00:00:00Z" };
    assert.equal(expiredPatch(p, NOW).trial_active, false);
    assert.equal(expiredPatch({ ...p, trial_ends_at: "2026-06-11T00:00:00Z" }, NOW), null);
});

// ── the AI and the files ────────────────────────────────────────────────────

/** One route's source, from its path to the next route. */
function route(p) {
    const i = SERVER.search(new RegExp(`app\\.post\\(\\s*["']${p}["']`));
    assert.ok(i > -1, `${p} is not a route`);
    const next = SERVER.slice(i + 10).search(/\napp\.(post|get|use)\(/);
    return SERVER.slice(i, next < 0 ? undefined : i + 10 + next);
}

for (const p of ["/local-ai/invokeAI", "/local-ai/invokeAIStream"]) {
    check(`${p} refuses a signed-out caller before the model is called`, () => {
        const body = route(p);
        const gate = body.search(/if \(!\w*user\w*(\?\.\w+)?\)/i);
        assert.ok(gate > -1, "nothing checks that somebody is signed in");
        const after = body.slice(gate, gate + 260);
        assert.match(after, /SIGN_IN_FIRST/, "the check does not refuse");
        assert.match(after, /return/, "the refusal does not stop the request");
        const call = body.search(/anthropic\.\w+|client\.messages|messages\.(create|stream)|runModel|callClaude/);
        assert.ok(call < 0 || gate < call, "the model is reached before the check");
    });
}

check("every route that takes a file asks who is sending it, before reading it", () => {
    const uploads = [...SERVER.matchAll(/app\.post\(([^\n]*?(?:receive\w+|upload\.\w+\([^)]*\))[^\n]*)/g)].map((m) => m[1]);
    assert.ok(uploads.length >= 2, "found no upload routes, so this check is reading nothing");
    for (const line of uploads) {
        const who = line.indexOf("requireSignIn");
        const takes = line.search(/receive\w+|upload\.\w+\(/);
        assert.ok(who > -1 && who < takes,
            `a file is taken from anybody: ${line.trim().slice(0, 100)}`);
    }
    for (const p of ["/local-ai/uploadFile", "/local-ai/extractDocumentText"]) {
        assert.match(route(p).split("\n")[0], /requireSignIn,/, `${p} does not require sign-in`);
    }
});
check("requireSignIn refuses, rather than only looking", () => {
    const i = SERVER.search(/(?:const|function) requireSignIn/);
    assert.ok(i > -1);
    const body = SERVER.slice(i, i + 500);
    assert.match(body, /if \(await authenticateRequest\(req\)\) return next\(\);[\s\S]{0,140}return res\.status\(401\)/);
    assert.equal(body.slice(0, body.indexOf("\n}")).match(/next\(\)/g).length, 1, "there is a second way through");
});
check("the browser sends its sign-in with a file", () => {
    const b = strip(read("src/api/base44Client.js"));
    const i = b.indexOf("/local-ai/uploadFile");
    assert.match(b.slice(i, i + 200), /headers: await getAuthHeader\(\)/);
});

// ── the account's columns ───────────────────────────────────────────────────

const list = (name) => {
    const m = SQL.match(new RegExp(`${name} constant text\\[\\] := array\\[([\\s\\S]*?)\\]`));
    assert.ok(m, `${name} is not in the migration`);
    return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
};
const OWN = list("own_columns");
const SERVER_KEYS = list("server_keys");
const PROFILE = JSON.parse(read("supabase/schema.json")).user_profiles;

check("the student's list holds nothing worth money, XP or rank", () => {
    for (const c of OWN) {
        assert.ok(PROFILE.includes(c), `${c} is not a user_profiles column`);
        assert.doesNotMatch(c, /xp|cred|tier|role|subscription|premium|trial|stripe|cost|chips|_used|streak|level$|atar_|acedit|created|email|user_id|banned|suspended/,
            `a student may write ${c}`);
    }
});

/** Every object literal handed to `<entity>.update|create(`, as its top-level keys. */
function writes(entity) {
    const out = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((d) => {
        const f = path.join(dir, d.name);
        if (d.isDirectory()) return walk(f);
        if (!/\.jsx?$/.test(d.name)) return;
        const src = strip(fs.readFileSync(f, "utf8"));
        for (const m of src.matchAll(new RegExp(`${entity}\\.(update|create|bulkUpdate|bulkCreate)\\(`, "g"))) {
            let depth = 1; let i = m.index + m[0].length;
            const start = i;
            for (; i < src.length && depth; i++) {
                if ("([{".includes(src[i])) depth++;
                if (")]}".includes(src[i])) depth--;
            }
            const args = src.slice(start, i - 1);
            const open = args.indexOf("{");
            const keys = [];
            let d2 = 0;
            for (let j = open; open > -1 && j < args.length; j++) {
                if (d2 === 1) {
                    const k = args.slice(j).match(/^([a-z_][a-z_0-9]*)\s*(?::(?!:)|(?=,|\s*\}))/i);
                    if (k && /[{,\s]/.test(args[j - 1]) && /[{,]\s*$/.test(args.slice(open, j))) keys.push(k[1]);
                }
                if ("([{".includes(args[j])) d2++;
                if (")]}".includes(args[j]) && --d2 === 0) break;
            }
            out.push({ file: path.relative(root, f), verb: m[1], keys });
        }
    });
    walk(path.join(root, "src"));
    return out;
}

check("no page writes a column the database will now refuse to change", () => {
    const all = writes("UserProfile");
    assert.ok(all.length > 8 && all.some((w) => w.keys.includes("extra")), "the scan found almost nothing");
    for (const w of all.filter((x) => x.verb === "update")) {
        for (const k of w.keys) {
            assert.ok(OWN.includes(k), `${w.file} writes user_profiles.${k}, which would silently not change`);
        }
    }
});
check("no page makes a board row or writes a figure onto one", () => {
    const all = writes("Leaderboard");
    assert.ok(all.length > 0, "the scan found nothing");
    for (const w of all) {
        assert.equal(w.verb, "update", `${w.file} creates a board row from the browser`);
        for (const k of w.keys) assert.ok(["is_anonymous", "user_name", "username"].includes(k), `${w.file} writes leaderboards.${k}`);
    }
});
check("no page writes the XP log or a league row", () => {
    assert.deepEqual([...writes("XPEvent"), ...writes("LeagueMembership")], []);
    assert.match(SQL, /drop policy if exists "xp_events_insert_own"/);
    assert.match(SQL, /drop policy if exists "league_memberships_update_own"/);
    assert.match(SQL, /drop policy if exists "leaderboards_insert_own"/);
});

check("everything bought, won or converted in `extra` is the server's", () => {
    // Read off the code that writes them, so a new purchase or award that is
    // not on the list fails here rather than being free to anybody.
    const sources = ["server.mjs", ...fs.readdirSync(path.join(root, "src/lib"))
        .filter((f) => /^(credStore|league|slate|friends|cosmetics|callouts?)\.js$/.test(f)).map((f) => `src/lib/${f}`)];
    const found = new Set();
    for (const f of sources) {
        for (const m of strip(read(f)).matchAll(/\b(cred_(?:owned|equipped|held|\w+_week)|xp_(?:converted\w*|boost_\w+)|\w+_award|callout_record|atar_history|friend_code)\s*:/g)) found.add(m[1]);
    }
    assert.ok(found.size >= 6, `only found ${[...found]}`);
    for (const k of found) if (!PROFILE.includes(k)) assert.ok(SERVER_KEYS.includes(k), `extra.${k} is written by the server and open to the student`);
});
check("the guards are attached, and only to a browser's writes", () => {
    assert.match(SQL, /before insert or update on public\.user_profiles\s+for each row execute function public\.guard_user_profile/);
    assert.match(SQL, /before update on public\.leaderboards\s+for each row execute function public\.guard_leaderboard_row/);
    assert.equal((SQL.match(/if not public\.is_browser_write\(\) then\s+return new;/g) || []).length, 2);
    assert.match(SQL, /in \('authenticated', 'anon'\)/);
});
check("the pages ask the server for what they used to write themselves", () => {
    const c = strip(read("src/api/supabaseClient.js"));
    const ported = c.slice(c.indexOf("PORTED_FUNCTIONS"));
    const readOnly = c.match(/READ_ONLY_FUNCTIONS[\s\S]*?\]\)/)?.[0] || "";
    for (const fn of ["syncAccount", "recordQuizTime"]) {
        assert.match(ported, new RegExp(`${fn}:\\s*'/local-ai/fn/${fn}'`), `${fn} is not wired`);
        assert.ok(readOnly && !readOnly.includes(fn), `${fn} writes, so it must drop the read cache`);
        assert.match(route(`/local-ai/fn/${fn}`), /status\(401\)|requireSignIn/, `${fn} answers a signed-out caller`);
    }
    assert.match(strip(read("src/Layout.jsx")), /invoke\('syncAccount'/);
});

console.log(`\naccountLock: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
