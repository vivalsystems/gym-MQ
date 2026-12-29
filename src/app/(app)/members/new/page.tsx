import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";
import { MemberFields } from "../member-form";
import { createMember } from "../actions";

export const metadata: Metadata = { title: "Thêm hội viên" };

export default function NewMemberPage() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Thêm hội viên" subtitle="Mã hội viên được sinh tự động" />
      <Card>
        <ActionForm action={createMember} submitLabel="Thêm hội viên" draftKey="them-hoi-vien"><MemberFields /></ActionForm>
      </Card>
    </div>
  );
}
