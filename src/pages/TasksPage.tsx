import { PageHeader } from "@/components/common";
import { TaskBoard } from "@/components/tasks/TaskBoard";

export default function TasksPage() {
  return (
    <>
      <PageHeader title="Tâches" subtitle="Priorisation, échéances et suivi de l'exécution." />
      <TaskBoard />
    </>
  );
}
