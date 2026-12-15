import { rolePage } from "@/src/components/role-page";
import { CompletedStudents } from "@/src/components/acdm/completed-students";
import { PageSkeleton, TableSkeleton } from "@/src/components/skeleton";

export default rolePage("academic", CompletedStudents, <PageSkeleton><TableSkeleton /></PageSkeleton>);
