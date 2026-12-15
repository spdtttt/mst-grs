import { rolePage } from "@/src/components/role-page";
import { NotCompletedStudents } from "@/src/components/acdm/incompleted-students";
import { PageSkeleton, TableSkeleton } from "@/src/components/skeleton";

export default rolePage("academic", NotCompletedStudents, <PageSkeleton><TableSkeleton /></PageSkeleton>);
