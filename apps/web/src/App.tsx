import { Link, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { EmptyState } from "./components/EmptyState";
import { AuctionsPage } from "./pages/AuctionsPage";
import { AuctionDetailPage } from "./pages/AuctionDetailPage";
import { NewAuctionPage } from "./pages/NewAuctionPage";

function NotFoundPage() {
  return (
    <div className="shell page-enter py-20">
      <EmptyState
        title="This page is off the floor"
        description="The link may be out of date. Head back to the auctions list to keep browsing."
        action={
          <Link to="/" className="btn btn-primary">
            Back to auctions
          </Link>
        }
      />
    </div>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<AuctionsPage />} />
        <Route path="auctions/new" element={<NewAuctionPage />} />
        <Route path="auctions/:id" element={<AuctionDetailPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
