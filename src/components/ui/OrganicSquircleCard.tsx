import Link from "next/link";
import type { ReactNode } from "react";

const cardStyle =
  "rounded-[28px] bg-white shadow-[0_12px_32px_rgba(15,23,42,0.06)]";

export default function OrganicSquircleCard({
  children,
  className = "",
  href,
}: {
  children: ReactNode;
  className?: string;
  href?: string;
}) {
  const classes = `${cardStyle} ${className}`;
  if (href) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }
  return <div className={classes}>{children}</div>;
}
