import type { Metadata } from "next";
import { ACTION_ROLES } from "@/lib/permissions";
import { requirePageRole } from "@/lib/auth";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { ActionForm } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";
import { MemberFields } from "../../member-form";
import { updateMember } from "../../actions";

export const metadata: Metadata = { title: "Sửa hồ sơ hội viên" };

export default async function EditMemberPage({ params }: PageProps<"/members/[id]/edit">) {
  await requirePageRole(ACTION_ROLES.memberWrite);
  const { id } = await params;
  const m = await db.member.findUnique({ where: { id: Number(id) } });
  if (!m) notFound();
  return (
    <div className="max-w-3xl">
      <PageHeader title={`Sửa hội viên ${m.code}`} />
      <Card>
        <ActionForm action={updateMember.bind(null, m.id)}><MemberFields m={m} /></ActionForm>
      </Card>
    </div>
  );
}
