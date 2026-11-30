import { Compass } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '../components/ui';

export function NotFoundPage() {
  return (
    <EmptyState
      icon={Compass}
      title="Page not found"
      actions={
        <Link to="/" className="btn btn-primary">
          Back to overview
        </Link>
      }
    >
      That page does not exist. Use the menu to get back on track.
    </EmptyState>
  );
}
