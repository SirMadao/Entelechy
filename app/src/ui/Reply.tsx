/** Keep the reply and its actions available together, even for long responses. */
export function Reply({ text }: { text: string }) {
  return <p className="nx-reply">{text}</p>;
}
