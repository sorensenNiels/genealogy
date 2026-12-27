/**
 * The fixed set of Handlebars templates `MailProcessor` knows how to render
 * (`apps/backend/src/mail/templates/*.hbs`) — never an arbitrary
 * caller-supplied filename, so there's no path-traversal surface onto the
 * templates directory. Same reasoning as a configurable-options key, except
 * this set is genuinely structural: adding a template is a code change (a
 * new .hbs file plus the context shape it expects), not something an admin
 * should be able to add at runtime.
 */
export type MailTemplate = "notification" | "invitation" | "two-factor-code";

export interface SendMail {
  to: string;
  subject: string;
  template: MailTemplate;
  /** Handed to the template verbatim as its render context. */
  context: Record<string, unknown>;
}
