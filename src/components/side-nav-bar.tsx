"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { IconType } from "react-icons";
import {
  MdApps,
  MdEditNote,
  MdHistory,
  MdFileDownload,
  MdManageAccounts,
} from "react-icons/md";
import { IoMenuOutline, IoListSharp, IoPeople } from "react-icons/io5";
import { IoIosStats, IoIosSettings } from "react-icons/io";
import { FaCircleCheck } from "react-icons/fa6";
import type { User } from "@/src/lib/auth/session";
import { ROLE_HOME, type Role } from "@/src/lib/domain";
import { LuClipboardList, LuImport } from "react-icons/lu";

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
  student: [
    { label: "แดชบอร์ด", href: "/std/dashboard", icon: MdApps },
    { label: "รายการคงค้าง", href: "/std/records", icon: MdEditNote },
    { label: "ประวัติการแก้ไข", href: "/std/history", icon: MdHistory },
  ],
  teacher: [
    { label: "แดชบอร์ด", href: "/teacher/dashboard", icon: MdApps },
    { label: "คำร้องของนักเรียน", href: "/teacher/records", icon: IoListSharp },
    { label: "ประวัติการแก้ไข", href: "/teacher/history", icon: MdHistory },
    { label: "ส่งออกข้อมูล", href: "/teacher/export", icon: MdFileDownload },
  ],
  academic: [
    { label: "แดชบอร์ด", href: "/acdm/dashboard", icon: MdApps },
    { label: "รายการรออนุมัติ", href: "/acdm/waiting-list", icon: IoListSharp },
    { label: "รายการคงค้าง", href: "/acdm/records", icon: MdEditNote },
    { label: "ประวัติการแก้ไขผลการเรียน", href: "/acdm/history", icon: MdHistory },
    { label: "ส่งออกข้อมูล", href: "/acdm/export", icon: MdFileDownload },
    { label: "ภาพรวมสถิติ", href: "/acdm/overview", icon: IoIosStats },
    { label: "รายชื่อนักเรียนที่ยังไม่เรียบร้อย", href: "/acdm/not-completed-students", icon: LuClipboardList },
    { label: "รายชื่อนักเรียนที่เรียบร้อยแล้ว", href: "/acdm/completed-students", icon: FaCircleCheck },
  ],
  admin: [
    { label: "รายชื่อนักเรียน", href: "/admin/students", icon: IoPeople },
    { label: "รายชื่อคุณครู", href: "/admin/teachers", icon: IoPeople },
    { label: "รายชื่อฝ่ายวัดผล", href: "/admin/academics", icon: IoPeople },
    { label: "รายชิ่อผู้บริหาร", href: "/admin/managers", icon: IoPeople },
    { label: "จัดการนักเรียนใหม่", href: "/admin/manage-student", icon: MdManageAccounts },
    { label: "นำเข้าข้อมูล", href: "/admin/import", icon: LuImport },
    { label: "ตั้งค่าระบบ", href: "/admin/setting", icon: IoIosSettings },
  ],
  manager: [
    { label: "ภาพรวมสถิติ", href: "/manager/overview", icon: IoIosStats },
    { label: "รายชื่อนักเรียนที่ยังไม่เรียบร้อย", href: "/manager/not-completed-students", icon: LuClipboardList },
    { label: "รายชื่อนักเรียนที่เรียบร้อยแล้ว", href: "/manager/completed-students", icon: FaCircleCheck },
  ],
};

// ข้อความไม่ตัดบรรทัด และไอคอนอยู่ตำแหน่งเดิมทั้งตอนหุบ/กาง (กึ่งกลางของ w-18)
// nav ตัดส่วนที่เกินทิ้ง ข้อความจึงค่อย ๆ โผล่จากซ้ายไปขวาตามความกว้าง
const itemClass =
  "flex w-full items-center gap-4 whitespace-nowrap px-6.5 py-3.5 text-left transition-colors";

// ต่ำกว่า lg (1024px) = มือถือ/แท็บเล็ต: ซ่อน sidebar เปิดด้วยปุ่มมุมบนซ้าย
const isMobile = () => matchMedia("(width < 64rem)").matches;

// ปุ่มเปิดเมนูอยู่ใน header (RoleLayout) คนละ component กับ SideNavBar จึงสั่งเปิดผ่าน event
const OPEN_NAV_EVENT = "open-nav";

// ปุ่มเปิดเมนูบนจอเล็ก: อยู่ใน header ให้ตรงกลางแนวตั้งเสมอ แม้ชื่อระบบตัดหลายบรรทัดจน header สูงขึ้น
// -my-3 ไม่ให้ปุ่มดัน header ให้สูงกว่าเดิม
export function MenuButton(): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_NAV_EVENT))}
      aria-label="เปิดเมนู"
      className="-my-3 shrink-0 cursor-pointer rounded-lg p-1.5 text-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white lg:hidden"
    >
      <IoMenuOutline />
    </button>
  );
}

export const SideNavBar = ({ user }: { user: User }) => {
  const [open, setOpen] = useState(true);
  // drawer ใช้เฉพาะจอเล็ก, open/hovered ใช้เฉพาะจอ lg ขึ้นไป
  const [drawer, setDrawer] = useState(false);
  // hover เก็บเป็น state แทน CSS :hover เพื่อให้กดหุบแล้วหุบทันทีแม้เมาส์ยังอยู่บน sidebar
  const [hovered, setHovered] = useState(false);
  const expanded = open || hovered;
  // ตอนหุบ ข้อความยังโผล่ที่ขอบ w-18 อยู่เล็กน้อย จึงจางทิ้ง
  const fade = `transition-opacity duration-250 ${expanded ? "" : "lg:opacity-0"}`;
  const pathname = usePathname();
  // ไฮไลต์เมนูที่กดทันที ไม่ต้องรอ server ตอบ: ผูกกับ pathname ตอนกด เปลี่ยนหน้าเสร็จก็กลับไปใช้ pathname เอง
  const [clicked, setClicked] = useState({ from: pathname, href: pathname });
  const current = clicked.from === pathname ? clicked.href : pathname;
  const home = ROLE_HOME[user.role];

  useEffect(() => {
    const openDrawer = (): void => setDrawer(true);
    window.addEventListener(OPEN_NAV_EVENT, openDrawer);
    return () => window.removeEventListener(OPEN_NAV_EVENT, openDrawer);
  }, []);

  return (
    // กล่องนอกจองพื้นที่ตาม open เท่านั้น ตอน hover nav ข้างในขยายลอยทับเนื้อหา ไม่ดันหน้า
    // จอเล็กไม่จองพื้นที่ drawer ลอยทับเนื้อหา
    <div
      className={`sticky top-0 z-40 h-screen w-0 shrink-0 transition-[width] duration-250 ${
        open ? "lg:w-63" : "lg:w-18"
      }`}
    >
      {drawer && (
        <div
          aria-hidden
          onClick={() => setDrawer(false)}
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
        />
      )}
      <nav
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={`bg-sidebar absolute inset-y-0 left-0 z-40 flex w-63 flex-col overflow-y-auto overflow-x-hidden text-gray-300 transition-[width,translate,visibility] duration-250 ${
          expanded ? "" : "lg:w-18"
        } ${hovered && !open ? "lg:shadow-2xl" : ""} ${
          drawer ? "max-lg:shadow-2xl" : "max-lg:invisible max-lg:-translate-x-full"
        }`}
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
            <p className="text-sidebar-active truncate text-sm font-semibold">
              {user.fullName}
            </p>
            <p className="truncate text-xs text-gray-300">
              {ROLE_LABEL[user.role]}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isMobile()) return setDrawer(false);
              // เปิดค้างอยู่: หุบทันทีแม้เมาส์ยังอยู่ / กางเพราะ hover: ปักให้เปิดค้าง
              // (กางเพราะ hover ไม่ต้องกดหุบ เลื่อนเมาส์ออกก็หุบเอง)
              setOpen(!open);
              setHovered(false);
            }}
            aria-label={open ? "ย่อเมนู" : "ปักเมนูให้เปิดค้างไว้"}
            aria-expanded={open}
            className={`cursor-pointer rounded text-3xl text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              expanded ? "" : "lg:invisible"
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
              href === home ? current === href : current.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  title={expanded ? undefined : label}
                  aria-current={active ? "page" : undefined}
                  onClick={(e) => {
                    setDrawer(false);
                    // ctrl/cmd/shift+คลิก = เปิดแท็บใหม่ หน้านี้ไม่เปลี่ยน ห้ามย้ายไฮไลต์
                    if (!e.ctrlKey && !e.metaKey && !e.shiftKey)
                      setClicked({ from: pathname, href });
                  }}
                  className={`${itemClass} ${
                    active
                      ? "bg-sidebar-active text-white"
                      : "text-gray-400 hover:text-white"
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
