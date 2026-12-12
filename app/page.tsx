import { guides } from "@/lib/guides";
import { LibraryExplorer } from "@/components/LibraryExplorer";

export default function Home() {
  return <LibraryExplorer guides={guides} />;
}
