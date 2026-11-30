import CVWorkspace from "../../../../components/cv/CVWorkspace";

export default async function CVPage({ params }) {
  const { id } = await params;

  return <CVWorkspace cvId={id} />;
}