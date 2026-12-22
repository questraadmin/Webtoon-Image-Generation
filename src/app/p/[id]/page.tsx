import { Project } from "../../../components/Project.tsx";
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <Project id={(await params).id} />; }
