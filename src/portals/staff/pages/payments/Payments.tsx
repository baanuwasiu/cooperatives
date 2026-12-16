import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { FileText, Plus, History } from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/shared/ui/sheet";
import PendingPayments from "./PendingPayments";
import NewPaymentRequest from "./NewPaymentRequest";
import PastPayments from "./PastPayments";

export default function Payments() {
  const [activeTab, setActiveTab] = useState("pending");
  const [showNewRequest, setShowNewRequest] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Payments</h1>
          <p className="text-sm text-muted-foreground">
            Manage pending payments, create new requests, and view payment history.
          </p>
        </div>
        <Button
          onClick={() => setShowNewRequest(true)}
          className="gap-1.5 bg-[#027502] hover:bg-[#025e02] text-white shrink-0"
        >
          <Plus className="h-4 w-4" />
          New Request
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="pending" className="gap-1.5">
            <FileText className="h-4 w-4" />
            Pending
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-1.5">
            <History className="h-4 w-4" />
            History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending">
          <PendingPayments />
        </TabsContent>
        <TabsContent value="history">
          <PastPayments />
        </TabsContent>
      </Tabs>

      <Sheet open={showNewRequest} onOpenChange={setShowNewRequest}>
        <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>New Payment Request</SheetTitle>
            <SheetDescription>
              Approval recognises the payable; payment clears Payment Holding.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4">
            <NewPaymentRequest onSuccess={() => setShowNewRequest(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
