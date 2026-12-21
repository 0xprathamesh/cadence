import { synthesize } from "../sarvam.js";
import { profileFor } from "../../src/profiles.js";
const catalog = {
  "claude-haiku-5-5": [
    "Claude",
    "tokens",
    "USD",
    0.1,
    0.5,
    "ANTHROPIC_API_KEY",
  ],
  "gpt-5.4": ["OpenAI", "tokens", "USD", 2.5, 15, "OPENAI_API_KEY"],
  "gpt-5.4-mini": ["OpenAI", "tokens", "USD", 0.75, 4.5, "OPENAI_API_KEY"],
  "bulbul:v3": ["Sarvam", "characters", "INR", 3, 0, "SARVAM_API_KEY"],
  eleven_flash_v2_5: [
    "ElevenLabs",
    "characters",
    "USD",
    0.04,
    0,
    "ELEVENLABS_API_KEY",
  ],
  eleven_multilingual_v2: [
    "ElevenLabs",
    "characters",
    "USD",
    0.08,
    0,
    "ELEVENLABS_API_KEY",
  ],
  "saaras:v3": ["Sarvam", "milliseconds", "INR", 0.49, 0, "SARVAM_API_KEY"],
};
export function models(env) {
  return Object.entries(catalog).map(
    ([id, [provider, unit, currency, input, output, key]]) => ({
      id,
      provider,
      unit,
      currency,
      input,
      output,
      enabled: !!env[key],
    }),
  );
}
export function price(model, input, output = 0, cached = 0, fx = 90) {
  const [provider, unit, currency, rate, out] = catalog[model];
  if (
    ![input, output, cached].every((x) => Number.isSafeInteger(x) && x >= 0) ||
    cached > input ||
    !(fx > 0)
  )
    throw Error("Invalid usage");
  const factor = model === "claude-haiku-5-5" && input > 100000 ? 5 : 1;
  const divisor = { tokens: 1000000, characters: 1000, milliseconds: 60000 }[
    unit
  ];
  const native =
    (((input - cached + cached * 0.1) * rate + output * out) * factor) /
    divisor;
  const usd = currency === "USD" ? native : native / fx;
  return {
    provider,
    unit,
    currency,
    native,
    usd,
    credits: usd * 100,
    inputRate: rate * factor,
    outputRate: out * factor,
  };
}
export function tracking(env, infra, team, purpose, round = null) {
  const fx = Number(env.INR_PER_USD || 90);
  async function record(
    model,
    input = 0,
    output = 0,
    cached = 0,
    success = true,
  ) {
    const p = price(model, input, output, cached, fx);
    await infra.db.run(
      `insert into usage_events(team,round,purpose,provider,model,unit,input_count,output_count,cached_count,currency,native_cost,usd_cost,credits,input_rate,output_rate,fx,success)
 values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        team.id,
        round,
        purpose,
        p.provider,
        model,
        p.unit,
        input,
        output,
        cached,
        p.currency,
        p.native,
        p.usd,
        p.credits,
        p.inputRate,
        p.outputRate,
        fx,
        success,
      ],
    );
    await infra.emit("usage", team.id);
  }
  async function generate({ system, messages }, max, signal) {
    const model = team.llm;
    const open = catalog[model]?.[0] === "OpenAI";
    const body = open
      ? {
          model,
          store: false,
          messages: [{ role: "developer", content: system }, ...messages],
          reasoning_effort: "none",
          max_completion_tokens: max,
        }
      : {
          model,
          system,
          messages,
          max_tokens: max,
          thinking: { type: "disabled" },
          output_config: { effort: "low" },
        };
    let result;
    try {
      const response = await fetch(
        open
          ? "https://api.openai.com/v1/chat/completions"
          : "https://api.anthropic.com/v1/messages",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(open
              ? { Authorization: "Bearer " + env.OPENAI_API_KEY }
              : {
                  "x-api-key": env.ANTHROPIC_API_KEY,
                  "anthropic-version": "2023-06-01",
                }),
          },
          body: JSON.stringify(body),
          signal,
        },
      );
      if (!response.ok) throw Error("Model unavailable");
      result = await response.json();
    } catch (e) {
      await record(model, 0, 0, 0, false);
      throw e;
    }
    const u = result.usage;
    const cached = open
      ? u.prompt_tokens_details?.cached_tokens || 0
      : u.cache_read_input_tokens || 0;
    await record(
      model,
      open ? u.prompt_tokens : u.input_tokens + cached,
      open ? u.completion_tokens : u.output_tokens,
      cached,
    );
    if (
      result.stop_reason === "max_tokens" ||
      result.choices?.[0]?.finish_reason === "length"
    )
      throw Error("Truncated model response");
    return open
      ? result.choices[0].message.content
      : result.content
          .filter((c) => c.type === "text")
          .map((c) => c.text)
          .join(" ");
  }
  async function speech(data, signal) {
    const model = team.voice;
    let response;
    try {
      if (model === "bulbul:v3")
        response = await synthesize(
          { ...env, SARVAM_TTS_MODEL: model },
          data,
          signal,
        );
      else {
        const p = profileFor(data.profile);
        const voice =
          env["ELEVEN_VOICE_" + p.name.toUpperCase()] ||
          (p.gender === "Male"
            ? "pNInz6obpgDQGcFmaJgB"
            : "EXAVITQu4vr4xnSDxMaL");
        response = await fetch(
          "https://api.elevenlabs.io/v1/text-to-speech/" +
            encodeURIComponent(voice) +
            "/stream?output_format=pcm_24000",
          {
            method: "POST",
            headers: {
              "xi-api-key": env.ELEVENLABS_API_KEY,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ model_id: model, text: data.text }),
            signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
          },
        );
      }
      if (!response.ok) throw Error("Voice unavailable");
    } catch (e) {
      await record(model, 0, 0, 0, false);
      throw e;
    }
    await record(model, Array.from(data.text).length);
    return response;
  }
  return { ...env, model: team.llm, generate, speech, record };
}
export async function report(db, env, user, days, team) {
  const admin = user.role === "admin";
  const teams = await db.rows(
    "select t.*,u.name from teams t join users u on t.id=u.id where $1::boolean or t.id=$2 order by u.name",
    [admin, user.id],
  );
  const rows = await db.rows(
    `select team,to_char(event_time at time zone 'Asia/Kolkata','YYYY-MM-DD') as "day",provider,model,purpose,unit,currency,round,
 sum(input_count)::float8 inputs,sum(output_count)::float8 outputs,sum(cached_count)::float8 cached,
 sum(native_cost)::float8 native,sum(usd_cost)::float8 usd,sum(credits)::float8 credits,
 count(*)::int calls,count(*) filter(where not success)::int failures from usage_events
 where ($1::int is null or team=$1) and event_time>=((now() at time zone 'Asia/Kolkata')::date - ($2::int-1))::timestamp at time zone 'Asia/Kolkata'
 group by team,"day",provider,model,purpose,unit,currency,round order by "day" desc,team,round desc`,
    [admin ? team || null : user.id, days],
  );
  return {
    teams,
    rows,
    models: models(env),
    fx: Number(env.INR_PER_USD || 90),
  };
}
