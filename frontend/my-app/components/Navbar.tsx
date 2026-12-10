import {
  Home,
  BookOpen,
  LogOut,
  Sun,
  Moon,
  User,
  Settings,
  ShieldCheck
} from "lucide-react";
import { ModeToggle } from "@/components/ModeToggle";
import Link from "next/link";

export default function Navbar() {
  return (
    <nav className="">
  <div className="w-full px-4 sm:px-6 lg:px-8">
    <div className="flex items-center h-16">
      <div className="flex items-center gap-3">
        <img
          className="h-8 w-8"
          src="https://studyos1.online/icon-logo.webp"
          alt="LibraryOS Logo"
        />
        <p
          className="font-bold text-2xl text-blue-400 dark:text-blue-200 space-x-1"
          style={{ textShadow: "0 0 5px #22d3ee, 0 0 14px #06b6d4" }}
        >
          studyOS
        </p>
      </div>

      <div className="flex items-center gap-4 ml-auto">
        <Link href="/">
          <Home size={22} />
        </Link>
        <Link href="/admin">
          <BookOpen size={22} />
        </Link>
        <Link href="/login">
          <LogOut size={22} />
        </Link>
        <ModeToggle />
      </div>
    </div>
  </div>
</nav>
  );
}