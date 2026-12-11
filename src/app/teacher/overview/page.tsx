import { rolePage } from "@/src/components/role-page";
import { Overview } from "@/src/components/teacher/overview";
import { PageSkeleton, StatsSkeleton } from "@/src/components/skeleton";

export default rolePage("teacher", Overview, <PageSkeleton><StatsSkeleton /></PageSkeleton>);
