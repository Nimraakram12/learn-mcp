/**
 * The two pages Better Auth's OAuth flow sends people to: sign in (or sign up)
 * and consent. Plain HTML and a few lines of script, no framework.
 *
 * Both pages pass the page's own query string back as `oauth_query`: Better Auth
 * signed it when it redirected here, and checks that signature to resume the
 * right OAuth request after sign-in or consent.
 */

const STYLE = `
  body { font-family: system-ui, sans-serif; max-width: 26rem; margin: 4rem auto; padding: 0 1rem; color: #1f2328; }
  h1 { font-size: 1.4rem; } label { display: block; margin: .8rem 0 .2rem; }
  input { width: 100%; padding: .55rem; box-sizing: border-box; border: 1px solid #aaa; border-radius: 6px; }
  button { margin-top: 1rem; padding: .6rem 1rem; border: 0; border-radius: 6px; background: #1f6feb; color: #fff; cursor: pointer; }
  button.secondary { background: #6e7781; } .error { color: #cf222e; min-height: 1.2em; } .muted { color: #57606a; }
  code { background: #f6f8fa; padding: .1rem .3rem; border-radius: 4px; word-break: break-all; }
`;

// Shared helper: POST JSON with the signed OAuth query, then follow the redirect Better Auth returns.
const SCRIPT_HELPERS = `
  const oauthQuery = location.search.slice(1);
  async function post(path, body) {
    const res = await fetch("/api/auth" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, oauth_query: oauthQuery }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || data.error_description || "Something went wrong (HTTP " + res.status + ").");
    if (data.url) { location.href = data.url; return; }
    throw new Error("Signed in, but there is no sign-in request to return to. Start again from Claude or ChatGPT.");
  }
`;

function page(title: string, body: string, script: string): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>${STYLE}</style></head>
<body>${body}<script>${SCRIPT_HELPERS}${script}</script></body></html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      // Pages that collect passwords must not be framed by other sites or cached.
      "X-Frame-Options": "DENY",
      "Cache-Control": "no-store",
    },
  });
}

export function signInPage(): Response {
  return page(
    "Sign in to Stockroom notes",
    `<h1>Sign in to Stockroom notes</h1>
     <p class="muted">Claude or ChatGPT sent you here to connect your notes.</p>
     <form id="form">
       <label for="name" id="name-label" hidden>Your name</label><input id="name" autocomplete="name" hidden>
       <label for="email">Email</label><input id="email" type="email" required autocomplete="email">
       <label for="password">Password (at least 10 characters)</label>
       <input id="password" type="password" required minlength="10" autocomplete="current-password">
       <p class="error" id="error"></p>
       <button id="submit">Sign in</button>
       <button type="button" class="secondary" id="toggle">I'm new: create an account</button>
     </form>`,
    `
    let signingUp = false;
    const $ = (id) => document.getElementById(id);
    $("toggle").onclick = () => {
      signingUp = !signingUp;
      $("name").hidden = $("name-label").hidden = !signingUp;
      $("submit").textContent = signingUp ? "Create account" : "Sign in";
      $("toggle").textContent = signingUp ? "I already have an account" : "I'm new: create an account";
    };
    $("form").onsubmit = async (e) => {
      e.preventDefault();
      $("error").textContent = "";
      const email = $("email").value, password = $("password").value;
      try {
        if (signingUp) await post("/sign-up/email", { name: $("name").value || email, email, password });
        else await post("/sign-in/email", { email, password });
      } catch (err) { $("error").textContent = err.message; }
    };`,
  );
}

export function consentPage(): Response {
  return page(
    "Allow access to your notes?",
    `<h1>Allow access to your notes?</h1>
     <p><code id="client"></code> wants to use your Stockroom notes as you, in your company.</p>
     <p class="muted">Requested access: <span id="scope"></span></p>
     <p class="error" id="error"></p>
     <button id="allow">Allow</button> <button class="secondary" id="deny">Deny</button>`,
    `
    const params = new URLSearchParams(location.search);
    // textContent, never innerHTML: the client ID and scopes come from the URL.
    document.getElementById("client").textContent = params.get("client_id") || "An app";
    document.getElementById("scope").textContent = params.get("scope") || "basic profile";
    const decide = (accept) => post("/oauth2/consent", { accept })
      .catch((err) => { document.getElementById("error").textContent = err.message; });
    document.getElementById("allow").onclick = () => decide(true);
    document.getElementById("deny").onclick = () => decide(false);`,
  );
}
