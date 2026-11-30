export default function KeyNotSetNotice({ message }: { message?: string }) {
  return (
    <p
      className="rounded-2xl border border-[#F6D782] bg-[#FFFBEB] px-3 py-2 text-xs font-medium leading-5 text-[#92400E]"
      role="status"
    >
      {message ?? "Key not set — configure API key in .env to enable live AI processing"}
    </p>
  );
}
