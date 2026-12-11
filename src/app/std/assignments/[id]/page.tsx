import { rolePage } from "@/src/components/role-page";
import { Assignment } from "@/src/components/student/assignment";
import { PageSkeleton, DetailSkeleton } from "@/src/components/skeleton";

export default rolePage("student", Assignment, <PageSkeleton back><DetailSkeleton /></PageSkeleton>);
