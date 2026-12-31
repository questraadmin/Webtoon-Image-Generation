import { ReadPage } from "../../../components/ReadPage.tsx";
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <ReadPage id={(await params).id} />; }
