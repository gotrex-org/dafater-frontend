import { ConfirmEntryView } from '@/modules/claude/components/ConfirmEntryView';

export default function ConfirmEntryPage({ params }: { params: { id: string } }) {
  return <ConfirmEntryView id={params.id} />;
}
