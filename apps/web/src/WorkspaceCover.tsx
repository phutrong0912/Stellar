import type { ReactNode } from 'react';

type CoverImage = 'workshop' | 'documents' | 'credit' | 'calculator';

export function WorkspaceCover({ id, title, image, children }: {
  id: string;
  title: string;
  image: CoverImage;
  children?: ReactNode;
}) {
  return (
    <header className={`workspace-cover cover-${image}`}>
      <div className="cover-copy">
        <h2 id={id}>{title}</h2>
        {children && <p>{children}</p>}
      </div>
      <div className="cover-photo" aria-hidden="true" />
    </header>
  );
}
