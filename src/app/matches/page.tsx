import MatchBoard from "@/components/match-board";
export const metadata = {
  title: "Your connections",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <MatchBoard />;
}
