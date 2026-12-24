/**
 * accountExpiry — what a lapsed subscription or trial changes on a profile.
 *
 * Layout used to decide this AND write it, from the browser, which only worked
 * because a student's own browser could write their subscription. Migration 0045
 * takes that away, so the server writes it (`loadUserProfile`) and the browser
 * only asks whether it is due, to know when to call `syncAccount`.
 *
 * Imported by server.mjs: no `@/` aliases here.
 */
const past = (at, now) => {
    if (!at) return false;                       // no date is not a lapsed one
    const t = new Date(at).getTime();
    return Number.isFinite(t) && t < now;
};

/** The columns to change, or null when nothing has lapsed. */
export function expiredPatch(profile, now = Date.now()) {
    if (!profile) return null;
    const patch = {};
    if (profile.subscription_tier === "premium" && past(profile.subscription_expires_at, now)) {
        patch.subscription_tier = "free";
        patch.user_role = "free_user";
        patch.subscription_expires_at = null;
        patch.ai_credits = 500;
    }
    if (profile.trial_active && past(profile.trial_ends_at, now)) {
        patch.trial_active = false;
        patch.subscription_active = false;
    }
    return Object.keys(patch).length ? patch : null;
}
