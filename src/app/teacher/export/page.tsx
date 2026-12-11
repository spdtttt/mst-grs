import { rolePage } from "@/src/components/role-page";
import { Export } from "@/src/components/teacher/export";
import { PageSkeleton, ExportSkeleton } from "@/src/components/skeleton";

export default rolePage("teacher", Export, <PageSkeleton><ExportSkeleton /></PageSkeleton>);
