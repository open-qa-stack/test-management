import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Application, NamedApi, ToolDefinition } from "@open-qa-stack/domain";
import { MAX_ANSWER_CHARACTERS } from "../src/api/api-tools.ts";
import { apiCallCode, apiTools, type ApiAccess } from "../src/index.ts";

/** A request the fake API received. */
interface Sent {
  readonly method: string;
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body?: unknown;
}

/** An answer of the fake API: its status, its headers and its body as sent; one without a type says none. */
interface Answer {
  readonly status?: number;
  readonly headers?: Record<string, string>;
  readonly body?: string;
  readonly untyped?: true;
  /** Whether it answers the same request made again at once, rather than the first time. */
  readonly again?: true;
}

/**
 * An API that answers what it is told, in order, and keeps what it received. A request made again at once, as the tool
 * makes a call that reads twice, is answered the same and counted apart, unless the next answer is one marked again, or an
 * error.
 */
function fakeApi(...answers: (Answer | Error)[]) {
  const sent: Sent[] = [];
  const repeated: Sent[] = [];
  let last: { key: string; answer: Answer | Error } | undefined;
  const send = async (url: URL | string, init?: RequestInit): Promise<Response> => {
    const request: Sent = {
      method: init!.method!,
      url: String(url),
      headers: init!.headers as Record<string, string>,
      ...(init!.body === undefined ? {} : { body: JSON.parse(init!.body as string) as unknown }),
    };
    const key = JSON.stringify(request);
    const again = last?.key === key;
    (again ? repeated : sent).push(request);
    const told = answers[0];
    // An error next in line answers the request made again: the API stopped answering in between.
    const otherwise = told instanceof Error || told?.again === true;
    const answer = again ? (otherwise ? answers.shift()! : last!.answer) : (answers.shift() ?? {});
    last = again ? undefined : { key, answer };
    if (answer instanceof Error) throw answer;
    return new Response(answer.body ?? null, {
      status: answer.status ?? 200,
      headers: answer.untyped === true ? {} : { "content-type": "application/json", ...answer.headers },
    });
  };
  return { sent, repeated, fetch: send as typeof fetch };
}

/** A JSON answer. */
const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Answer => ({ status, headers, body: JSON.stringify(body) });

/** An application of the shop, with one API in the environment local, explored as told, and a test account demo. */
const shop = (exploration?: "read-only" | "read-write", apis: NamedApi[] = [{ name: "backend", baseUrl: "http://shop.test/api/" }]): Application => ({
  id: "shop",
  name: "Shop",
  type: "web-and-api",
  authentication: { method: "form", accounts: [{ name: "demo", usernameEnv: "SHOP_USER", passwordEnv: "SHOP_PASSWORD" }] },
  environments: [{ name: "local", uiUrl: "http://shop.test", ...(exploration === undefined ? {} : { exploration }), apis }],
});

/** The tool of the shop, and what its API received. */
function called(application: Application, answers: (Answer | Error)[], access: Partial<ApiAccess> = {}) {
  const api = fakeApi(...answers);
  const tools = apiTools([application], { environment: "local", env: { SHOP_USER: "ada@shop.test", SHOP_PASSWORD: "s3cret!" }, fetch: api.fetch, ...access });
  const call = (args: object) => (tools[0] as ToolDefinition).execute(args) as Promise<Record<string, unknown>>;
  return { tools, call, sent: api.sent, repeated: api.repeated };
}

describe("the tool that calls the API of an application", () => {
  it("sends the key an API asks with every call, in place of a header the agent writes for it, and never shows it", async () => {
    const keyed = shop(undefined, [
      { name: "backend", baseUrl: "http://shop.test/api/", key: { header: "Authorization", prefix: "Bearer ", valueEnv: "SHOP_KEY" } },
    ]);
    const { tools, call, sent } = called(keyed, [json({ echo: "key b318ad73" })], { env: { SHOP_KEY: "b318ad73" } });
    assert.match(tools[0]!.description, /The key that backend asks of every call is sent by itself: never write it, nor its header\./);
    const result = await call({ method: "GET", path: "/orders", headers: { authorization: "Bearer guess", "x-trace": "1" } });
    assert.deepEqual(sent[0]!.headers, { accept: "application/json", "x-trace": "1", Authorization: "Bearer b318ad73" });
    assert.doesNotMatch(JSON.stringify(result), /b318ad73|guess/);
    assert.match(String(result.code), /headers: \{ "x-trace": "1" \}/);
    // Without its variable, the header is sent empty, for the API to answer that the key is missing.
    const unset = called(shop(undefined, [{ name: "backend", baseUrl: "http://shop.test/api/", key: { header: "X-Key", valueEnv: "SHOP_KEY" } }]), [json({})]);
    await unset.call({ method: "GET", path: "/orders" });
    assert.equal(unset.sent[0]!.headers["X-Key"], "");
  });

  it("is given for each application that has an API in the environment, and none for one that has none", () => {
    const desk: Application = { ...shop(), id: "desk", environments: [{ name: "local", uiUrl: "http://desk.test" }] };
    const elsewhere: Application = { ...shop(), id: "ledger", environments: [{ name: "staging", apis: [{ name: "b", baseUrl: "http://l.test" }] }] };
    const tools = apiTools([shop(), desk, elsewhere], { environment: "local", env: {} });
    assert.deepEqual(
      tools.map((tool) => tool.name),
      ["shop_call_api"],
    );
    assert.match(
      tools[0]!.description,
      /^Calls the API of Shop in the environment local: backend\. .* \(accounts: demo\), .* only GET, HEAD and OPTIONS are sent\./,
    );
    const bare = apiTools([{ ...shop(), authentication: { method: "none" } }], { environment: "local", env: {} });
    assert.match(bare[0]!.description, /\(accounts: none\)/);
    assert.deepEqual((bare[0]!.parameters as { required: string[] }).required, ["method", "path"]);
  });

  it("reads: sends the query and the headers, credentials read from the environment, and numbers each call, giving the code that makes it again", async () => {
    const { call, sent } = called(shop(), [json({ items: [{ id: 7, name: "Ada" }] }), { body: "pong", headers: { "content-type": "text/plain" } }]);
    const listed = await call({ method: "GET", path: "/customers", query: { q: "Ada" }, headers: { "x-user": "{{demo.username}}" } });
    assert.deepEqual(sent[0], {
      method: "GET",
      url: "http://shop.test/api/customers?q=Ada",
      headers: { accept: "application/json", "x-user": "ada@shop.test" },
    });
    assert.deepEqual(listed, {
      action: 1,
      status: 200,
      body: { items: [{ id: 7, name: "Ada" }] },
      code: 'const response1 = await request.get("customers", { params: { q: "Ada" }, headers: { "x-user": `${process.env.SHOP_USER!}` } });\nconst body1 = await response1.json().catch(() => undefined);',
    });
    // A value of an earlier answer is read from it, in the call and in its code; an answer that is no JSON is no body to read.
    const pinged = await call({ method: "GET", path: "/customers/{{1.items.0.id}}/ping" });
    assert.equal(sent[1]!.url, "http://shop.test/api/customers/7/ping");
    assert.deepEqual(pinged, { action: 2, status: 200, body: "pong", code: "const response2 = await request.get(`customers/${body1.items[0].id}/ping`);" });
  });

  it("refuses what it cannot send, saying what to write instead, and says when the API does not answer", async () => {
    const { call, sent } = called(shop(), [new Error("connect ECONNREFUSED")]);
    assert.match(
      String((await call({ method: "POST", path: "/customers", body: {} })).error),
      /^Nothing was sent: POST creates, changes or removes data, and the environment local is explored without changing any\./,
    );
    for (const path of ["/customers/{{9.id}}", "/x/{{ghost.password}}", "/x/{{demo.token}}", "/x/{{.}}"])
      assert.match(
        String((await call({ method: "GET", path })).error),
        /names neither a test account and its username or password nor a value of the body of an earlier call/,
        path,
      );
    assert.equal(sent.length, 0);
    assert.match(
      String((await call({ method: "GET", path: "/customers" })).error),
      /^GET \/customers got no answer: connect ECONNREFUSED\. Check that the API of Shop runs at http:\/\/shop\.test\/api\/\.$/,
    );
  });

  it("refuses a value of an answer that holds none there", async () => {
    const { call } = called(shop(), [json([1]), json("x")]);
    await call({ method: "GET", path: "/list" });
    assert.match(String((await call({ method: "GET", path: "/list/{{1.0.id}}" })).error), /\{\{1\.0\.id\}\} names neither/);
  });

  it("writes where the environment allows: removes only what the session created, by where the answer said or by its identifier", async () => {
    const { call, sent } = called(shop("read-write"), [
      json({ customerId: "c1", name: "Oqas Ada" }, 201, { location: "http://shop.test/api/customers/c1" }),
      { status: 204 },
      json({}),
      json({}),
      json({ id: 9 }),
      json({}),
      json({ id: "n1" }, 500),
    ]);
    const made = await call({
      method: "POST",
      path: "/customers",
      body: { name: "Oqas Ada", password: "{{demo.password}}", tags: ["x", 1, true, null], "first-name": "Ada" },
    });
    assert.deepEqual(sent[0]!.body, { name: "Oqas Ada", password: "s3cret!", tags: ["x", 1, true, null], "first-name": "Ada" });
    assert.equal(made["location"], "/customers/c1");
    assert.equal(
      made["code"],
      'const response1 = await request.post("customers", { data: { name: "Oqas Ada", password: `${process.env.SHOP_PASSWORD!}`, tags: ["x", 1, true, null], "first-name": "Ada" } });\nconst body1 = await response1.json().catch(() => undefined);',
    );
    assert.match(String((await call({ method: "DELETE", path: "/customers" })).error), /^Nothing was sent: \/customers is no record this session created/);
    assert.equal((await call({ method: "DELETE", path: "/customers/{{1.customerId}}" }))["status"], 204);
    // Once removed, it is no longer the session's to remove; one put at its path is.
    assert.match(String((await call({ method: "DELETE", path: "/customers/c1" })).error), /is no record this session created/);
    await call({ method: "PUT", path: "/orders/o1", body: { total: 1 } });
    assert.equal((await call({ method: "DELETE", path: "/orders/o1" }))["status"], 200);
    await call({ method: "POST", path: "/orders/", body: {} });
    assert.equal((await call({ method: "DELETE", path: "/orders/9" }))["status"], 200);
    // A call that failed created nothing.
    await call({ method: "POST", path: "/notes", body: {} });
    assert.match(String((await call({ method: "DELETE", path: "/notes/n1" })).error), /is no record this session created/);
  });

  it("keeps a location on another site as it is, and answers without a body", async () => {
    const { call } = called(shop("read-write"), [
      { status: 201, headers: { location: "http://files.test/f1", "content-type": "text/plain" } },
      { status: 200, body: "" },
    ]);
    const made = await call({ method: "POST", path: "/files", body: [] });
    assert.deepEqual([made["location"], made["body"]], ["http://files.test/f1", ""]);
    assert.equal((await call({ method: "HEAD", path: "/files" }))["body"], "");
  });

  it("masks the passwords of the accounts and the secrets in what it answers, and cuts a long body", async () => {
    const long = "x".repeat(MAX_ANSWER_CHARACTERS + 10);
    const whole: [number, unknown][] = [];
    const { call } = called(shop(), [json({ echo: "s3cret!", key: "sk-1" }), json({ long })], {
      secrets: ["sk-1"],
      whole: (action, body) => whole.push([action, body]),
    });
    assert.deepEqual((await call({ method: "GET", path: "/echo" }))["body"], { echo: "[secret]", key: "[secret]" });
    const cut = await call({ method: "GET", path: "/long" });
    assert.equal(cut["truncated"], true);
    assert.equal(String(cut["body"]).length, MAX_ANSWER_CHARACTERS + 1);
    // Who checks an answer is told all of it, its secrets masked as in what the model is given.
    assert.deepEqual(whole, [
      [1, { echo: "[secret]", key: "[secret]" }],
      [2, { long }],
    ]);
  });

  it("calls the API named among several, and numbers its calls as the harness counts them", async () => {
    let next = 41;
    const twice = shop(undefined, [
      { name: "backend", baseUrl: "http://shop.test/api" },
      { name: "files", baseUrl: "http://files.test" },
    ]);
    const { tools, call, sent } = called(twice, [json({})], { number: () => (next += 1) });
    assert.deepEqual((tools[0]!.parameters as { required: string[] }).required, ["method", "path", "api"]);
    assert.equal((await call({ method: "GET", path: "/f", api: "files" }))["action"], 42);
    assert.equal(sent[0]!.url, "http://files.test/f");
  });

  it("reads an answer that says no type as text, sends an empty credential the environment lacks, and sends with the fetch of the platform by default", async () => {
    const { call, sent } = called(shop(), [{ untyped: true }], { env: {} });
    const told = await call({ method: "GET", path: "/who", headers: { "x-user": "{{demo.username}}" } });
    assert.deepEqual([told["body"], sent[0]!.headers["x-user"]], ["", ""]);
    const local = apiTools([shop(undefined, [{ name: "backend", baseUrl: "http://127.0.0.1:9" }])], { environment: "local", env: {}, timeoutMs: 2000 });
    assert.match(String(((await local[0]!.execute({ method: "GET", path: "/x" })) as { error: string }).error), /^GET \/x got no answer: /);
  });
});

describe("a call that writes as a test account", () => {
  const NOTE = /^This call wrote as the test account demo, which every test signs in with: .* Try what cannot be put back with an account you create/;
  const signIn = { method: "POST", path: "/auth", body: { email: "{{demo.username}}", password: "{{demo.password}}" } };

  it("is told once whose data it changed: neither the sign-in, nor a read, nor a write the API refused, nor one as nobody", async () => {
    const { call, tools } = called(shop("read-write"), [
      json({ token: "t1" }),
      json({ id: "me" }),
      json({ message: "no city" }, 400),
      json({ id: 7 }),
      json({ id: 8 }),
      json({ id: 9 }),
    ]);
    assert.match(tools[0]!.description, /Every test signs in with the test accounts: change nothing of an account itself/);
    const as = { headers: { "X-Auth-Token": "{{1.token}}" } };
    assert.equal((await call(signIn))["note"], undefined);
    assert.equal((await call({ method: "GET", path: "/user", ...as }))["note"], undefined);
    assert.equal((await call({ method: "POST", path: "/customers", ...as, body: {} }))["note"], undefined);
    assert.match((await call({ method: "POST", path: "/customers", ...as, body: { city: "Zurich" } }))["note"] as string, NOTE);
    // The account was told of: the calls after it are not told again.
    assert.equal((await call({ method: "POST", path: "/customers", ...as, body: { city: "Bern" } }))["note"], undefined);
    assert.equal((await call({ method: "POST", path: "/customers", body: { city: "Basel" } }))["note"], undefined);
  });

  it("is one that reads a value of an answer got as the account, however far from its sign-in", async () => {
    const { call } = called(shop("read-write"), [json({ token: "t1" }), json({ id: "me" }), json({ id: 3 })]);
    await call(signIn);
    await call({ method: "GET", path: "/user", headers: { "X-Auth-Token": "{{1.token}}" } });
    assert.match((await call({ method: "PUT", path: "/customers/{{2.id}}/address", body: { city: "Zurich" } }))["note"] as string, NOTE);
  });

  it("is told nothing of accounts where the application declares none", () => {
    const open: Application = { ...shop("read-write"), authentication: { method: "none" } };
    assert.doesNotMatch(apiTools([open], { environment: "local", env: {} })[0]!.description, /test accounts/);
  });
});

describe("a call that reads, made twice", () => {
  it("tells the values of the body that changed between the two, and nothing when none did, when the second got no answer, or for a call that writes", async () => {
    const { call, sent, repeated } = called(shop("read-write"), [
      json({ timestamp: "t1", id: 7, items: [{ at: 1 }, { at: 2 }], tags: ["a"], extra: 1 }),
      { ...json({ timestamp: "t2", id: 7, items: [{ at: 1 }, { at: 3 }], tags: ["a", "b"], other: 1 }), again: true },
      json({ id: 8 }),
      json({ id: 9 }, 201),
      json("x"),
      new Error("reset"),
    ]);
    assert.deepEqual((await call({ method: "GET", path: "/quotes/7" }))["changing"], ["timestamp", "items.1.at", "tags", "extra", "other"]);
    // The same answer twice changes nothing.
    assert.equal((await call({ method: "GET", path: "/quotes/8" }))["changing"], undefined);
    // A call that writes is made once.
    await call({ method: "POST", path: "/quotes", body: {} });
    assert.deepEqual(
      [sent.map((request) => request.method), repeated.map((request) => request.url)],
      [
        ["GET", "GET", "POST"],
        ["http://shop.test/api/quotes/7", "http://shop.test/api/quotes/8"],
      ],
    );
    // A second call that gets no answer tells nothing of what changes.
    const lost = await call({ method: "GET", path: "/notes" });
    assert.equal(lost["changing"], undefined);
  });
});

describe("the code of a call", () => {
  it("escapes what a template literal would read, and writes a key that is no name quoted", () => {
    const variable = () => "V";
    assert.equal(
      apiCallCode({ method: "GET", path: "/a`b${c}/{{2.x}}" }, 3, false, variable),
      "const response3 = await request.get(`a\\`b\\${c}/${body2.x}`);",
    );
    assert.equal(
      apiCallCode({ method: "GET", path: "/{{1.a b.0}}", query: {}, headers: {} }, 2, false, variable),
      'const response2 = await request.get(`${body1["a b"][0]}`);',
    );
  });
});
