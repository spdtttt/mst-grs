import { rolePage } from "@/src/components/role-page";
import { Assign } from "@/src/components/teacher/assign";
import { PageSkeleton, DetailSkeleton } from "@/src/components/skeleton";

export default rolePage("teacher", Assign, <PageSkeleton back><DetailSkeleton /></PageSkeleton>);
