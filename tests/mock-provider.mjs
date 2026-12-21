if (process.env.DB_NAME !== "cadence_ui_test" || process.env.PORT !== "4178")
  throw Error("Isolated test server only");
globalThis.fetch = async (url, opts) => {
  if (String(url).includes("text-to-speech"))
    return new Response(Buffer.alloc(12000));
  const { system, messages } = JSON.parse(opts.body);
  const input = JSON.parse(messages.at(-1).content);
  const cite = {
    source: input.sources?.[0].id,
    quote: input.sources?.[0].text.slice(0, 80),
  };
  const text =
    input.question && input.sources
      ? JSON.stringify({
          findings: [{ ...cite, observation: "A submitted example." }],
        })
      : input.criteria
        ? JSON.stringify({
            rows: input.criteria.map((_, i) => ({
              ...cite,
              criterion: i + 1,
              followUp: "How did you test the outcome?",
              points: 74,
              evidence: "Sample feedback",
            })),
          })
        : input.currentSlot
          ? "PROBE Where would you inspect the keys?"
          : "How would you trace checkout state?";
  return Response.json({
    usage: {
      input_tokens: 800,
      output_tokens: 80,
      prompt_tokens: 300,
      completion_tokens: 40,
    },
    choices: [{ message: { content: text } }],
    content: [{ type: "text", text }],
  });
};
