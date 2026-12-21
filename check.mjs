const res = await fetch("https://api.anthropic.com/v1/models", {
  headers: {
    "anthropic-version": "2023-06-01",
    "x-api-key": process.env.ANTHROPIC_API_KEY,
  },
});
const body = await res.json();
console.log(
  res.status,
  body.data?.map((x) => x.id).filter((x) => x.includes("haiku")) ||
    body.error?.type,
);
