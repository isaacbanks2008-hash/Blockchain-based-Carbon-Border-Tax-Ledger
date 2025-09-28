(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-SHIPMENT-ID u101)
(define-constant ERR-INVALID-PRODUCT-TYPE u102)
(define-constant ERR-INVALID-QUANTITY u103)
(define-constant ERR-INVALID-CO2-FOOTPRINT u104)
(define-constant ERR-INVALID-DOCUMENT-HASH u105)
(define-constant ERR-INVALID-ORIGIN u106)
(define-constant ERR-INVALID-DESTINATION u107)
(define-constant ERR-INVALID-TIMESTAMP u108)
(define-constant ERR-SUBMISSION-ALREADY-EXISTS u109)
(define-constant ERR-SUBMISSION-NOT-FOUND u110)
(define-constant ERR-INVALID-STATUS u111)
(define-constant ERR-USER-REGISTRY-NOT-SET u112)
(define-constant ERR-INVALID-EMISSION-UNIT u113)
(define-constant ERR-INVALID-CURRENCY u114)
(define-constant ERR-INVALID-UPDATE-PARAM u115)
(define-constant ERR-UPDATE-NOT-ALLOWED u116)
(define-constant ERR-MAX-SUBMISSIONS-EXCEEDED u117)
(define-constant ERR-INVALID-IMPORTER u118)
(define-constant ERR-INVALID-EXPORTER u119)
(define-constant ERR-INVALID-VERIFIER u120)

(define-data-var next-submission-id uint u0)
(define-data-var max-submissions uint u100000)
(define-data-var submission-fee uint u500)
(define-data-var user-registry-contract (optional principal) none)

(define-map submissions
  uint
  {
    shipment-id: (string-utf8 100),
    product-type: (string-utf8 50),
    quantity: uint,
    co2-footprint: uint,
    document-hash: (buff 32),
    origin: (string-utf8 100),
    destination: (string-utf8 100),
    timestamp: uint,
    submitter: principal,
    emission-unit: (string-utf8 20),
    currency: (string-utf8 20),
    status: (string-utf8 20),
    importer: principal,
    exporter: principal
  }
)

(define-map submissions-by-shipment
  (string-utf8 100)
  uint)

(define-map submission-updates
  uint
  {
    update-co2-footprint: uint,
    update-quantity: uint,
    update-timestamp: uint,
    updater: principal,
    update-status: (string-utf8 20)
  }
)

(define-read-only (get-submission (id uint))
  (map-get? submissions id)
)

(define-read-only (get-submission-updates (id uint))
  (map-get? submission-updates id)
)

(define-read-only (is-submission-registered (shipment-id (string-utf8 100)))
  (is-some (map-get? submissions-by-shipment shipment-id))
)

(define-private (validate-shipment-id (id (string-utf8 100)))
  (if (and (> (len id) u0) (<= (len id) u100))
      (ok true)
      (err ERR-INVALID-SHIPMENT-ID))
)

(define-private (validate-product-type (type (string-utf8 50)))
  (if (and (> (len type) u0) (<= (len type) u50))
      (ok true)
      (err ERR-INVALID-PRODUCT-TYPE))
)

(define-private (validate-quantity (qty uint))
  (if (> qty u0)
      (ok true)
      (err ERR-INVALID-QUANTITY))
)

(define-private (validate-co2-footprint (footprint uint))
  (if (> footprint u0)
      (ok true)
      (err ERR-INVALID-CO2-FOOTPRINT))
)

(define-private (validate-document-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
      (ok true)
      (err ERR-INVALID-DOCUMENT-HASH))
)

(define-private (validate-origin (orig (string-utf8 100)))
  (if (and (> (len orig) u0) (<= (len orig) u100))
      (ok true)
      (err ERR-INVALID-ORIGIN))
)

(define-private (validate-destination (dest (string-utf8 100)))
  (if (and (> (len dest) u0) (<= (len dest) u100))
      (ok true)
      (err ERR-INVALID-DESTINATION))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-emission-unit (unit (string-utf8 20)))
  (if (or (is-eq unit "kgCO2e") (is-eq unit "tCO2e"))
      (ok true)
      (err ERR-INVALID-EMISSION-UNIT))
)

(define-private (validate-currency (cur (string-utf8 20)))
  (if (or (is-eq cur "STX") (is-eq cur "USD") (is-eq cur "EUR"))
      (ok true)
      (err ERR-INVALID-CURRENCY))
)

(define-private (validate-status (stat (string-utf8 20)))
  (if (or (is-eq stat "pending") (is-eq stat "verified") (is-eq stat "rejected"))
      (ok true)
      (err ERR-INVALID-STATUS))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-private (check-user-role (user principal) (role (string-utf8 20)))
  (let ((registry (unwrap! (var-get user-registry-contract) (err ERR-USER-REGISTRY-NOT-SET))))
    (contract-call? registry get-user-role user)
  )
)

(define-public (set-user-registry-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get user-registry-contract)) (err ERR-NOT-AUTHORIZED))
    (var-set user-registry-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-submissions (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get user-registry-contract)) (err ERR-USER-REGISTRY-NOT-SET))
    (var-set max-submissions new-max)
    (ok true)
  )
)

(define-public (set-submission-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get user-registry-contract)) (err ERR-USER-REGISTRY-NOT-SET))
    (var-set submission-fee new-fee)
    (ok true)
  )
)

(define-public (submit-emission
  (shipment-id (string-utf8 100))
  (product-type (string-utf8 50))
  (quantity uint)
  (co2-footprint uint)
  (document-hash (buff 32))
  (origin (string-utf8 100))
  (destination (string-utf8 100))
  (emission-unit (string-utf8 20))
  (currency (string-utf8 20))
  (importer principal)
  (exporter principal)
)
  (let (
        (next-id (var-get next-submission-id))
        (current-max (var-get max-submissions))
        (registry (var-get user-registry-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-SUBMISSIONS-EXCEEDED))
    (try! (validate-shipment-id shipment-id))
    (try! (validate-product-type product-type))
    (try! (validate-quantity quantity))
    (try! (validate-co2-footprint co2-footprint))
    (try! (validate-document-hash document-hash))
    (try! (validate-origin origin))
    (try! (validate-destination destination))
    (try! (validate-emission-unit emission-unit))
    (try! (validate-currency currency))
    (try! (validate-principal importer))
    (try! (validate-principal exporter))
    (asserts! (is-none (map-get? submissions-by-shipment shipment-id)) (err ERR-SUBMISSION-ALREADY-EXISTS))
    (asserts! (is-ok (check-user-role tx-sender "importer")) (err ERR-NOT-AUTHORIZED))
    (let ((registry-recipient (unwrap! registry (err ERR-USER-REGISTRY-NOT-SET))))
      (try! (stx-transfer? (var-get submission-fee) tx-sender registry-recipient))
    )
    (map-set submissions next-id
      {
        shipment-id: shipment-id,
        product-type: product-type,
        quantity: quantity,
        co2-footprint: co2-footprint,
        document-hash: document-hash,
        origin: origin,
        destination: destination,
        timestamp: block-height,
        submitter: tx-sender,
        emission-unit: emission-unit,
        currency: currency,
        status: "pending",
        importer: importer,
        exporter: exporter
      }
    )
    (map-set submissions-by-shipment shipment-id next-id)
    (var-set next-submission-id (+ next-id u1))
    (print { event: "emission-submitted", id: next-id })
    (ok next-id)
  )
)

(define-public (update-submission
  (submission-id uint)
  (update-co2-footprint uint)
  (update-quantity uint)
  (update-status (string-utf8 20))
)
  (let ((submission (map-get? submissions submission-id)))
    (match submission
      s
        (begin
          (asserts! (is-eq (get submitter s) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-co2-footprint update-co2-footprint))
          (try! (validate-quantity update-quantity))
          (try! (validate-status update-status))
          (asserts! (is-ok (check-user-role tx-sender "importer")) (err ERR-NOT-AUTHORIZED))
          (map-set submissions submission-id
            {
              shipment-id: (get shipment-id s),
              product-type: (get product-type s),
              quantity: update-quantity,
              co2-footprint: update-co2-footprint,
              document-hash: (get document-hash s),
              origin: (get origin s),
              destination: (get destination s),
              timestamp: block-height,
              submitter: (get submitter s),
              emission-unit: (get emission-unit s),
              currency: (get currency s),
              status: update-status,
              importer: (get importer s),
              exporter: (get exporter s)
            }
          )
          (map-set submission-updates submission-id
            {
              update-co2-footprint: update-co2-footprint,
              update-quantity: update-quantity,
              update-timestamp: block-height,
              updater: tx-sender,
              update-status: update-status
            }
          )
          (print { event: "submission-updated", id: submission-id })
          (ok true)
        )
      (err ERR-SUBMISSION-NOT-FOUND)
    )
  )
)

(define-public (get-submission-count)
  (ok (var-get next-submission-id))
)

(define-public (check-submission-existence (shipment-id (string-utf8 100)))
  (ok (is-submission-registered shipment-id))
)