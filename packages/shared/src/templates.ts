export const TEMPLATE_NAMES = ["welcome", "otp", "receipt"] as const;
type TemplateName = (typeof TEMPLATE_NAMES)[number];

const templates: Record<TemplateName, { subject: string; body: string }> = {
  welcome: {
    subject: "Welcome, {{name}}!",
    body: "Hi {{name}}, thanks for joining us.",
  },
  otp: {
    subject: "Your verification code",
    body: "Your code is {{code}}. It expires in 10 minutes.",
  },
  receipt: {
    subject: "Receipt #{{orderId}}",
    body: "Thanks {{name}}. We received your payment of {{amount}}.",
  },
};

export function renderTemplate(name: string, vars: Record<string, string>) {
  const t = templates[name as TemplateName];
  if (!t) throw new Error(`Unknown template: ${name}`);
  const fill = (s: string) =>
    s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? "");
  return { subject: fill(t.subject), body: fill(t.body) };
}
