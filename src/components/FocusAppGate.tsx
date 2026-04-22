"use client";

import dynamic from "next/dynamic";

const FocusApp = dynamic(
  () => import("./FocusApp").then((m) => m.FocusApp),
  { ssr: false, loading: () => <FocusAppSkeleton /> }
);

function FocusAppSkeleton() {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
      <div className="h-32 animate-pulse rounded-2xl bg-zinc-900/60" />
      <div className="mt-8 h-64 animate-pulse rounded-2xl bg-zinc-900/40" />
    </div>
  );
}

export function FocusAppGate() {
  return <FocusApp />;
}
