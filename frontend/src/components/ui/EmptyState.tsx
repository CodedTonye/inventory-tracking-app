import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      <div className="w-12 h-12 rounded-2xl bg-forest-50 dark:bg-forest-950 border border-forest-200 dark:border-forest-800 flex items-center justify-center text-forest-700 dark:text-forest-300 mb-4">
        {icon}
      </div>
      <h3 className="text-base font-bold text-[#102019] dark:text-[#eaf3ef]">{title}</h3>
      <p className="text-sm text-[#5d7469] dark:text-[#8aa89b] max-w-sm mt-1">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  totalElements,
  onChange,
}: {
  page: number;
  totalPages: number;
  totalElements: number;
  onChange: (nextPage: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3 border-t border-[#e2ece7] dark:border-[#1a3128] text-xs text-[#597166] dark:text-[#8ba89c]">
      <span className="tabular-nums">
        Page <strong className="text-[#102019] dark:text-white">{page + 1}</strong> of{' '}
        <strong className="text-[#102019] dark:text-white">{totalPages}</strong> ({totalElements} total)
      </span>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={page <= 0}
          onClick={() => onChange(page - 1)}
          icon={<ChevronLeft className="w-3.5 h-3.5" />}
        >
          Previous
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={page + 1 >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}
