# OMS Phase 9.3 — Returns & Refunds

**Document:** 009.3  
**Version:** 1.0  
**Last updated:** July 20, 2026

## Flow

```
Customer requests return
  → Admin approve / reject
  → Pickup scheduled (picked_up)
  → Warehouse received
  → QC per line (restock | damaged | discard | repair)
  → Restock via StockMovementService OR damage bucket
  → Refund (full/partial, original/manual/wallet-ready)
  → Credit note (CN-*)
  → Order → partially_returned / refunded / partially_refunded
```

## Exchange-ready

`exchanges` table + `return_type: return | exchange`. Exchange creates a pending exchange row; fulfillment of replacement is Phase 9.4+.

## Credit notes

GST-ready credit notes linked to refund + original invoice. PDF under `uploads/credit-notes/`.
