"use client";

import { Check, CheckCheck } from "lucide-react";

interface ReadReceiptProps {
  read: boolean;
}

export function ReadReceipt({ read }: ReadReceiptProps) {
  if (read) {
    return <CheckCheck className="h-3.5 w-3.5 text-blue-500" />;
  }
  return <Check className="h-3.5 w-3.5 text-muted-foreground" />;
}
