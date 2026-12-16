import { Routes, Route, Navigate } from "react-router-dom";
import MembersLayout from "@/portals/member/pages/MembersLayout";
import MemberDashboard from "@/portals/member/pages/MemberDashboard";
import MemberShopping from "@/portals/member/pages/MemberShopping";
import MemberSavings from "@/portals/member/pages/MemberSavings";
import MemberLoans from "@/portals/member/pages/MemberLoans";
import MemberLoanThreshold from "@/portals/member/pages/MemberLoanThreshold";
import MemberGuarantorRequests from "@/portals/member/pages/MemberGuarantorRequests";
import MemberWithdrawals from "@/portals/member/pages/MemberWithdrawals";
import MemberProfilePortal from "@/portals/member/pages/MemberProfile";
import MemberRegister from "@/portals/member/pages/MemberRegister";
import MemberDirectDeposit from "@/portals/member/pages/MemberDirectDeposit";
import MemberBalanceOffset from "@/portals/member/pages/MemberBalanceOffset";
import MemberMarketSurvey from "@/portals/member/pages/MemberMarketSurvey";

export default function MemberPortal() {
  return (
    <Routes>
      <Route index element={<Navigate to="dashboard" replace />} />
      <Route path="register" element={<MemberRegister />} />
      <Route element={<MembersLayout />}>
        <Route path="dashboard" element={<MemberDashboard />} />
        <Route path="withdrawals" element={<MemberWithdrawals />} />
        <Route path="savings" element={<MemberSavings />} />
        <Route path="loans" element={<MemberLoans />} />
        <Route path="guarantor-requests" element={<MemberGuarantorRequests />} />
        <Route path="shopping" element={<MemberShopping />} />
        <Route path="loans/threshold" element={<MemberLoanThreshold />} />
        <Route path="market-survey" element={<MemberMarketSurvey />} />
        <Route path="direct-deposit" element={<MemberDirectDeposit />} />
        <Route path="balance-offset" element={<MemberBalanceOffset />} />
        <Route path="profile" element={<MemberProfilePortal />} />
      </Route>
    </Routes>
  );
}
