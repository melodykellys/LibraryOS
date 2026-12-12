import Image from "next/image";
import logo from "@/assets/studyos.png";

export function StudyOSLogo({
  size,
  className,
  priority = false,
}: {
  size: number;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={logo}
      alt=""
      width={size}
      height={size}
      className={className}
      priority={priority}
    />
  );
}
