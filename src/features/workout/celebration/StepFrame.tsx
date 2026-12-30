"use client";
import { useEffect, useRef } from "react";
import { cn } from "@/src/components/ui";

const line = { fill: "none", strokeWidth: 13, strokeLinecap: "round", strokeLinejoin: "round" } as const;
/** Las formas de las portadas, sueltas alrededor de la pieza. */
const PAPERS = [
  <circle key="1" cx="38" cy="118" r="13" fill="var(--color-orange-strong)" />,
  <path key="2" d="M20 208l18-18 18 18" {...line} stroke="var(--color-forest)" />,
  <path key="3" d="M314 104v8a16 16 0 0 0 32 0v-8" {...line} stroke="var(--color-blue)" />,
  <circle key="4" cx="344" cy="206" r="10" fill="var(--color-cream)" />,
  <path key="5" d="M350 262l-16 15 11 18" {...line} stroke="var(--color-orange-strong)" />,
  <circle key="6" cx="26" cy="286" r="11" fill="var(--color-blue)" />,
  <path key="7" d="M72 156l12-14" {...line} stroke="var(--color-cream)" />,
  <path key="8" d="M306 168l12 14" {...line} stroke="var(--color-orange-strong)" />,
  <path key="9" d="M14 150v12" {...line} stroke="var(--color-cream)" />,
];

export function Papers() {
  return (
    <svg viewBox="0 0 375 366" aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 h-[366px] w-[375px] max-w-none -translate-x-1/2 -translate-y-1/2">
      {PAPERS.map((p, i) => (
        <g key={p.key} className="origin-center animate-pop-in [transform-box:fill-box] motion-reduce:animate-none" style={{ animationDelay: `${300 + i * 45}ms` }}>
          {p}
        </g>
      ))}
    </svg>
  );
}

/** Lo que aparece debajo del título, un toque después que lo anterior. */
export function Rise({ i, as: Tag = "div", className, children, ...rest }: { i: number; as?: "div" | "section" | "ul" | "p"; className?: string; children: React.ReactNode; "aria-label"?: string }) {
  return (
    <Tag {...rest} className={cn("w-full animate-rise-in motion-reduce:animate-none", className)} style={{ animationDelay: `${120 + i * 110}ms` }}>
      {children}
    </Tag>
  );
}

/** El marco de un paso: la pieza de color, el título (que recibe el foco: así el lector lo dice) y lo que va debajo. */
export function StepFrame({ title, detail, party, piece, children }: { title: string; detail?: string; /** Hay algo que festejar: papelitos. */ party?: boolean; piece?: React.ReactNode; children?: React.ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center gap-4 overflow-x-clip px-[16px] pt-3 pb-5 text-center [@media(max-height:700px)]:gap-3 [@media(max-height:700px)]:pt-1.5">
      {piece && (
        <div className={cn("relative grid w-full place-items-center", party && "min-h-[196px]")}>
          {party && <Papers />}
          <div className="relative animate-pop-in motion-reduce:animate-none">{piece}</div>
        </div>
      )}
      <Rise i={1}>
        <h2 ref={heading} tabIndex={-1} className="font-title text-[length:min(2.125rem,11vw)] leading-[1.1] outline-none [overflow-wrap:anywhere]">
          {title}
        </h2>
        {detail && <p className="mt-1.5 text-ui-md break-words text-fg-muted">{detail}</p>}
      </Rise>
      {children}
    </div>
  );
}
