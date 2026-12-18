/**
 * Pluggable identity-based age verification (18+).
 *
 * A self-declared checkbox is NEVER sufficient. The production path must use
 * an approved provider performing document/face or public-record checks.
 * The 'stub' provider exists only for local development and always returns
 * verified=false unless ALLOW_STUB_AGE_PASS=true is explicitly set in a
 * non-production environment - so nothing accidentally ships "verified".
 */

const providers = {
  async stub(user /*, payload */) {
    const devPass = process.env.NODE_ENV !== 'production' && process.env.ALLOW_STUB_AGE_PASS === 'true';
    return {
      provider: 'stub',
      verified: !!devPass,
      sessionId: `stub-${user._id}`,
      note: devPass
        ? 'DEV MODE auto-pass enabled (ALLOW_STUB_AGE_PASS=true) - do not ship this.'
        : 'Stub provider cannot verify identity; configure a real provider.',
    };
  },

  // Example integration shape for a real vendor (IDnow / Yoti / Persona):
  // async idnow(user, { sessionId }) {
  //   const resp = await fetch(`https://api.idnow.eu/sessions/${sessionId}`, { headers: authHeaders() });
  //   const data = await resp.json();
  //   return { provider: 'idnow', verified: data.status === 'completed' && data.result.age_verified === true, sessionId };
  // },
};

exports.verify = async function verify(user, payload = {}) {
  const name = process.env.AGE_VERIFICATION_PROVIDER || 'stub';
  const fn = providers[name];
  if (!fn) throw Object.assign(new Error(`Unknown age-verification provider: ${name}`), { status: 500 });
  return fn(user, payload);
};
