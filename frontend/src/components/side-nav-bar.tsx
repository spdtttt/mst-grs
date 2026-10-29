"use client";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { IconType } from "react-icons";
import {
  MdApps,
  MdEditNote,
  MdHistory,
  MdFileDownload,
} from "react-icons/md";
import { IoMenuOutline } from "react-icons/io5";
import type { User } from "../lib/auth";
import { ROLE_HOME, type Role } from "../lib/domain";

type NavItem = { label: string; href: string; icon: IconType };

const ROLE_LABEL: Record<Role, string> = {
  student: "นักเรียน",
  teacher: "คุณครู",
  academic: "ฝ่ายวัดผล",
  admin: "ผู้ดูแลระบบ",
  manager: "ผู้บริหาร",
};

// เมนูของแต่ละ role: เพิ่มรายการได้ที่นี่
const MENUS: Record<Role, NavItem[]> = {
  student: [{ label: "แดชบอร์ด", href: ROLE_HOME.student, icon: MdApps }],
  teacher: [
    { label: "แดชบอร์ด", href: "/teacher/dashboard", icon: MdApps },
    { label: "คำร้องของนักเรียน", href: "/teacher/records", icon: MdEditNote },
    { label: "ประวัติการแก้ไข", href: "/teacher/history", icon: MdHistory },
    { label: "ส่งออกข้อมูล", href: "/teacher/export", icon: MdFileDownload },
  ],
  academic: [{ label: "แดชบอร์ด", href: ROLE_HOME.academic, icon: MdApps }],
  admin: [{ label: "แดชบอร์ด", href: ROLE_HOME.admin, icon: MdApps }],
  manager: [{ label: "แดชบอร์ด", href: ROLE_HOME.manager, icon: MdApps }],
};

// ข้อความไม่ตัดบรรทัด และไอคอนอยู่ตำแหน่งเดิมทั้งตอนหุบ/กาง (กึ่งกลางของ w-18)
// nav ตัดส่วนที่เกินทิ้ง ข้อความจึงค่อย ๆ โผล่จากซ้ายไปขวาตามความกว้าง
const itemClass =
  "flex w-full items-center gap-4 whitespace-nowrap px-6.5 py-3.5 text-left transition-colors";

export const SideNavBar = ({ user }: { user: User }) => {
  const [open, setOpen] = useState(true);
  // hover เก็บเป็น state แทน CSS :hover เพื่อให้กดหุบแล้วหุบทันทีแม้เมาส์ยังอยู่บน sidebar
  const [hovered, setHovered] = useState(false);
  const expanded = open || hovered;
  // ตอนหุบ ข้อความยังโผล่ที่ขอบ w-18 อยู่เล็กน้อย จึงจางทิ้ง
  const fade = `transition-opacity duration-250 ${expanded ? "" : "opacity-0"}`;
  const pathname = usePathname();
  const home = ROLE_HOME[user.role];

  return (
    // กล่องนอกจองพื้นที่ตาม open เท่านั้น ตอน hover nav ข้างในขยายลอยทับเนื้อหา ไม่ดันหน้า
    <div
      className={`sticky top-0 h-screen shrink-0 transition-[width] duration-250 ${
        open ? "w-63" : "w-18"
      }`}
    >
      <nav
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={`font-noto bg-sidebar absolute inset-y-0 left-0 z-40 flex flex-col overflow-y-auto overflow-x-hidden text-gray-300 transition-[width] duration-250 ${
          expanded ? "w-63" : "w-18"
        } ${hovered && !open ? "shadow-2xl" : ""}`}
      >
        {/* User Info + Hamburger */}
        <div className="flex w-63 shrink-0 items-center gap-2 border-b border-gray-700 px-4 py-3">
          <Image
            src="/avatar.png"
            alt=""
            width={10}
            height={10}
            className="size-10 shrink-0 rounded-full"
          />
          <div className={`min-w-0 flex-1 ${fade}`}>
            <p className="text-sidebar-active truncate text-xs font-semibold">
              {user.fullName}
            </p>
            <p className="truncate text-xs text-gray-300">
              {ROLE_LABEL[user.role]}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              // เปิดค้างอยู่: หุบทันทีแม้เมาส์ยังอยู่ / กางเพราะ hover: ปักให้เปิดค้าง
              // (กางเพราะ hover ไม่ต้องกดหุบ เลื่อนเมาส์ออกก็หุบเอง)
              setOpen(!open);
              setHovered(false);
            }}
            aria-label={open ? "ย่อเมนู" : "ปักเมนูให้เปิดค้างไว้"}
            aria-expanded={open}
            className={`cursor-pointer rounded text-3xl text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              expanded ? "" : "invisible"
            }`}
          >
            <IoMenuOutline />
          </button>
        </div>

        {/* Menu */}
        <ul className="flex-1 mt-5">
          {MENUS[user.role].map(({ label, href, icon: Icon }) => {
            // หน้าแรกของ role ต้องตรงเป๊ะ ไม่งั้นจะ active ทุกหน้าย่อย
            const active =
              href === home ? pathname === href : pathname.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  title={expanded ? undefined : label}
                  aria-current={active ? "page" : undefined}
                  className={`${itemClass} ${
                    active
                      ? "bg-sidebar-active font-semibold text-white"
                      : "hover:text-white"
                  }`}
                >
                  <Icon className="shrink-0 text-lg" />
                  <span className={`${fade} text-sm`}>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
};
