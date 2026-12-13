import { WorkspaceSkeleton } from "@/components/WorkspaceSkeleton";

export default function MembersLoading() {
  return <WorkspaceSkeleton label="Loading RBAC matrix and tenant members…" />;
}
