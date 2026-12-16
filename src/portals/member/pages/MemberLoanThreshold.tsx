
import { useNavigate } from "react-router-dom";
import { ArrowLeft, FileText } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { Badge } from "@/shared/ui/badge";

const thresholdData = [
  { grade: "GL 01", step: "1-5", maxLoan: 150000 },
  { grade: "GL 02", step: "1-5", maxLoan: 200000 },
  { grade: "GL 03", step: "1-5", maxLoan: 250000 },
  { grade: "GL 04", step: "1-8", maxLoan: 350000 },
  { grade: "GL 05", step: "1-8", maxLoan: 450000 },
  { grade: "GL 06", step: "1-10", maxLoan: 600000 },
  { grade: "GL 07", step: "1-10", maxLoan: 800000 },
  { grade: "GL 08", step: "1-10", maxLoan: 1000000 },
  { grade: "GL 09", step: "1-10", maxLoan: 1200000 },
  { grade: "GL 10", step: "1-12", maxLoan: 1500000 },
  { grade: "GL 12", step: "1-12", maxLoan: 2000000 },
  { grade: "GL 13", step: "1-12", maxLoan: 2500000 },
  { grade: "GL 14", step: "1-15", maxLoan: 3000000 },
  { grade: "GL 15", step: "1-15", maxLoan: 3500000 },
  { grade: "GL 16", step: "1-15", maxLoan: 4000000 },
  { grade: "GL 17", step: "1-15", maxLoan: 5000000 },
];

const MemberLoanThreshold = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b px-4 py-3 flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate("/members/dashboard")}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="font-semibold text-foreground">33⅓ Deduction Threshold</h1>
      </div>

      <div className="p-4 md:p-6 max-w-2xl mx-auto space-y-4">
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="p-4 flex gap-3">
            <FileText className="h-5 w-5 text-primary mt-0.5 shrink-0" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">Internal Memo — Corporate Affairs Commission</p>
              <p className="text-xs text-muted-foreground">
                RE: Maximum Loan Threshold Based on 33⅓% (Thirty-Three One-Third Percent) Deduction Rule
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Guidelines</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-2">
            <p>
              In accordance with the Federal Government Financial Regulations, the total monthly deduction
              from any staff member's salary shall not exceed <strong className="text-foreground">33⅓%</strong> (thirty-three one-third percent)
              of the gross salary.
            </p>
            <p>
              This includes all statutory deductions, cooperative savings, loan repayments, and other
              obligations. Members are advised to review their grade level and step below to determine
              their maximum eligible loan amount.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-sm">Threshold Table</CardTitle>
            <Badge variant="secondary" className="text-xs">2025 Schedule</Badge>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Grade Level</TableHead>
                    <TableHead className="text-xs">Steps</TableHead>
                    <TableHead className="text-xs text-right">Max Loan (₦)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {thresholdData.map((row) => (
                    <TableRow key={row.grade}>
                      <TableCell className="text-xs font-medium">{row.grade}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{row.step}</TableCell>
                      <TableCell className="text-xs text-right font-semibold">
                        ₦{row.maxLoan.toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <p className="text-[10px] text-muted-foreground text-center py-2">
          This document is for reference only. Actual eligibility may depend on existing obligations and administrative review.
        </p>
      </div>
    </div>
  );
};

export default MemberLoanThreshold;
