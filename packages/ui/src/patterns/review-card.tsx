import { Star } from 'lucide-react';
import { Card, CardContent } from '../components/card';
import { cn } from '../lib/utils';

export interface ReviewCardProps {
  author: string;
  rating: number;
  body: string;
  date?: string;
  className?: string;
}

export function ReviewCard({ author, rating, body, date, className }: ReviewCardProps) {
  return (
    <Card className={cn('shadow-soft rounded-friendly', className)}>
      <CardContent className="p-comfort space-y-3">
        <div className="flex items-center gap-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={cn('h-4 w-4', i < rating ? 'fill-spark-500 text-spark-500' : 'text-muted-foreground')}
            />
          ))}
        </div>
        <p className="text-body-md text-foreground">&ldquo;{body}&rdquo;</p>
        <div className="flex items-center justify-between text-body-sm text-muted-foreground">
          <span className="font-medium text-foreground">{author}</span>
          {date && <span>{date}</span>}
        </div>
      </CardContent>
    </Card>
  );
}
