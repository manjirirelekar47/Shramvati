/**
 * Dedicated localized copy for the Buyer role, Public SHG Storefronts,
 * Incoming Order Requests (with AI pre-check), Buyer Payment Ledger,
 * and Leader Receivables dashboard.
 *
 * Includes EN, MR, HI, and KN (Kannada) dictionaries so all new labels are
 * ready across Shramvati's supported locales with zero raw key leaks.
 */

export type BuyerCopyLocale = "en" | "mr" | "hi" | "kn";

export interface BuyerFeatureCopy {
  nav: {
    browseShgs: string;
    placeOrder: string;
    myOrders: string;
    payments: string;
    catalog: string;
    activeOrdersTab: string;
    incomingRequestsTab: string;
    receivablesTab: string;
    back: string;
    backToBuyerWorkspace: string;
    backToCatalog: string;
    backToDashboard: string;
    backToMyOrders: string;
    backToOrders: string;
    signInOrSwitch: string;
  };
  categories: {
    all: string;
    garments: string;
    food: string;
    food_products: string;
    handicrafts: string;
    bags_packaging: string;
    handloom_textiles: string;
    personal_care: string;
    festive_gifting: string;
    other: string;
  };
  customCategoryLabel: string;
  customCategoryPlaceholder: string;
  paymentStatuses: {
    unpaid: string;
    advance_paid: string;
    balance_due: string;
    fully_paid: string;
  };
  requestStatuses: {
    incoming: string;
    quote_ready: string;
    counter_quote_sent: string;
    declined: string;
    buyer_accepted: string;
    buyer_declined: string;
  };
  buyerProfile: {
    heading: string;
    subheading: string;
    roleBadge: string;
    identityTitle: string;
    displayNameLabel: string;
    businessNameLabel: string;
    businessNamePlaceholder: string;
    phoneLabel: string;
    emailLabel: string;
    emailPlaceholder: string;
    deliveryAddressLabel: string;
    deliveryAddressPlaceholder: string;
    gstLabel: string;
    gstPlaceholder: string;
    saveBtn: string;
    savingBtn: string;
    savedNote: string;
    statsTitle: string;
    activeOrders: string;
    totalSpent: string;
    pendingBalance: string;
    savedShgsTitle: string;
    noSavedShgs: string;
    browseShgsCta: string;
    languageTitle: string;
    switchRoleCta: string;
    logoutCta: string;
  };
  browse: {
    eyebrow: string;
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    itemsCount: string;
    membersCount: string;
    viewStorefront: string;
    saveShg: string;
    savedShg: string;
    emptyTitle: string;
    emptyBody: string;
    placeDirectCta: string;
    myOrdersCta: string;
    recommendedHeading: string;
    nearYouBadge: string;
    matchesNeedsBadge: string;
    noItemsYetBadge: string;
  };
  buyerAuth: {
    signInTab: string;
    createAccountTab: string;
    heading: string;
    subtitle: string;
    nameLabel: string;
    namePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    businessLabel: string;
    businessPlaceholder: string;
    addressLabel: string;
    addressPlaceholder: string;
    submitBtn: string;
    submittingBtn: string;
    emptyNameError: string;
    invalidPhoneError: string;
    failedError: string;
    independentNote: string;
  };
  storefront: {
    eyebrow: string;
    subtitle: string;
    copyLink: string;
    copiedLink: string;
    scanQr: string;
    moqLabel: string;
    perUnit: string;
    orderBtn: string;
    emptyCatalog: string;
    modalTitle: string;
    quantityLabel: string;
    deadlineLabel: string;
    buyerNameLabel: string;
    contactLabel: string;
    deliveryAddressLabel: string;
    budgetLabel: string;
    photoUrlLabel: string;
    uploadPhotoLabel: string;
    removePhotoBtn: string;
    photoUploadHint: string;
    profileSyncedNote: string;
    notesLabel: string;
    sendRequestBtn: string;
    sendingBtn: string;
    cancelBtn: string;
    successTitle: string;
    successBody: string;
    notFound: string;
  };
  placeOrder: {
    eyebrow: string;
    title: string;
    subtitle: string;
    selectShgLabel: string;
    itemLabel: string;
    categoryLabel: string;
    submitBtn: string;
  };
  myOrders: {
    eyebrow: string;
    title: string;
    subtitle: string;
    emptyTitle: string;
    emptyBody: string;
    acceptQuoteBtn: string;
    declineQuoteBtn: string;
    payNowBtn: string;
    viewLiveBtn: string;
    quoteOffered: string;
    advanceTerms: string;
    proposedDeadline: string;
    qcProofCount: string;
  };
  payments: {
    eyebrow: string;
    title: string;
    subtitle: string;
    totalOrder: string;
    paidSoFar: string;
    balanceDue: string;
    upiSectionTitle: string;
    utrLabel: string;
    utrPlaceholder: string;
    amountLabel: string;
    screenshotLabel: string;
    submitProofBtn: string;
    awaitingVerification: string;
    razorpayUnavailable: string;
    openPaymentLink: string;
    receiptsTitle: string;
    noReceipts: string;
    downloadReceipt: string;
    emptyTitle: string;
    emptyBody: string;
  };
  catalogManage: {
    eyebrow: string;
    title: string;
    subtitle: string;
    storefrontCardTitle: string;
    copyLinkBtn: string;
    copiedBtn: string;
    openPublicBtn: string;
    addItemTitle: string;
    editItemTitle: string;
    itemTitleLabel: string;
    categoryLabel: string;
    descriptionLabel: string;
    moqLabel: string;
    minPriceLabel: string;
    maxPriceLabel: string;
    photosLabel: string;
    saveBtn: string;
    cancelEditBtn: string;
    activeLabel: string;
    pausedLabel: string;
    editBtn: string;
    deleteBtn: string;
    emptyCatalog: string;
  };
  incoming: {
    eyebrow: string;
    title: string;
    subtitle: string;
    emptyTitle: string;
    emptyBody: string;
    precheckTitle: string;
    capacityLabel: string;
    wageFloorLabel: string;
    intakeLabel: string;
    advisoryNote: string;
    acceptQuoteBtn: string;
    counterQuoteBtn: string;
    declineBtn: string;
    quoteTotalLabel: string;
    advancePctLabel: string;
    proposedDeadlineLabel: string;
    reasonLabel: string;
    confirmActionBtn: string;
    cancelBtn: string;
    conflictWarning: string;
  };
  receivables: {
    eyebrow: string;
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    filterAll: string;
    totalReceivable: string;
    totalCollected: string;
    pendingProofs: string;
    cols: {
      buyer: string;
      contact: string;
      orderQty: string;
      total: string;
      advancePaid: string;
      balance: string;
      status: string;
      proof: string;
    };
    confirmUtrBtn: string;
    viewProofBtn: string;
    partialLinkBtn: string;
    fullLinkBtn: string;
    emptyBody: string;
    razorpayDisabledHint: string;
  };
}

const BUYER_COPY_MAP: Record<BuyerCopyLocale, BuyerFeatureCopy> = {
  en: {
    nav: {
      browseShgs: "Browse SHGs",
      placeOrder: "Place Order",
      myOrders: "My Orders",
      payments: "Payments",
      catalog: "Catalog",
      activeOrdersTab: "Active Orders",
      incomingRequestsTab: "Incoming Requests",
      receivablesTab: "Buyer Receivables",
      back: "Back",
      backToBuyerWorkspace: "Back to Buyer Workspace",
      backToCatalog: "Back to Catalog",
      backToDashboard: "Back to Dashboard",
      backToMyOrders: "Back to My Orders",
      backToOrders: "Back to Orders",
      signInOrSwitch: "Sign In / Switch Role",
    },
    categories: {
      all: "All Categories",
      garments: "Garments & Tailoring",
      food: "Food Products & Spices",
      food_products: "Food Products & Spices",
      handicrafts: "Handicrafts & Home Decor",
      bags_packaging: "Bags & Eco-Packaging",
      handloom_textiles: "Handloom & Textiles",
      personal_care: "Personal Care & Herbal",
      festive_gifting: "Festive & Corporate Gifting",
      other: "Other",
    },
    customCategoryLabel: "Custom Category",
    customCategoryPlaceholder: "e.g. Terracotta Lamps, Brassware",
    paymentStatuses: {
      unpaid: "Unpaid",
      advance_paid: "Advance Paid",
      balance_due: "Balance Due",
      fully_paid: "Fully Paid",
    },
    requestStatuses: {
      incoming: "Pending Review",
      quote_ready: "Quote Ready",
      counter_quote_sent: "Counter-Quote Sent",
      declined: "Declined",
      buyer_accepted: "Quote Accepted",
      buyer_declined: "Quote Declined",
    },
    buyerProfile: {
      heading: "Buyer Profile",
      subheading: "Manage your organization details, delivery address, and SHG bulk order account.",
      roleBadge: "Verified Buyer Account",
      identityTitle: "Business & Contact Details",
      displayNameLabel: "Buyer Name",
      businessNameLabel: "Business / Organization Name",
      businessNamePlaceholder: "e.g. Sahyadri Retail Co.",
      phoneLabel: "Phone Number",
      emailLabel: "Email Address",
      emailPlaceholder: "e.g. orders@company.com",
      deliveryAddressLabel: "Default Delivery Address",
      deliveryAddressPlaceholder: "Street, landmark, city, state, PIN code",
      gstLabel: "GST / Invoice Number (Optional)",
      gstPlaceholder: "e.g. 27AABCU9603R1ZM",
      saveBtn: "Save Buyer Profile",
      savingBtn: "Saving…",
      savedNote: "Buyer profile saved.",
      statsTitle: "Order Summary",
      activeOrders: "Active Orders",
      totalSpent: "Total Spent",
      pendingBalance: "Pending Balance",
      savedShgsTitle: "Saved & Recent SHGs",
      noSavedShgs: "No saved SHGs yet. Browse the storefront directory to bookmark groups.",
      browseShgsCta: "Browse SHGs",
      languageTitle: "Preferred Language",
      switchRoleCta: "Switch Role",
      logoutCta: "Logout",
    },
    browse: {
      eyebrow: "Shramvati Buyer Workspace",
      title: "Browse SHG Storefronts",
      subtitle: "Discover verified women's Self-Help Groups, explore transparent MOQs and price ranges, and place direct bulk orders.",
      searchPlaceholder: "Search by SHG name, city, or product…",
      itemsCount: "catalog items",
      membersCount: "members",
      viewStorefront: "Open Storefront",
      saveShg: "Save",
      savedShg: "Saved",
      emptyTitle: "No matching SHG storefronts",
      emptyBody: "Try clearing your search filter or check back soon for newly listed groups.",
      placeDirectCta: "Place Custom Bulk Order",
      myOrdersCta: "View My Orders",
      recommendedHeading: "Recommended for You",
      nearYouBadge: "Near You",
      matchesNeedsBadge: "Matches Your Needs",
      noItemsYetBadge: "New SHG · Open for custom orders",
    },
    buyerAuth: {
      signInTab: "Sign In as Buyer",
      createAccountTab: "Create Buyer Account",
      heading: "Create your independent Buyer account",
      subtitle: "No SHG invite code needed. Browse and order from any SHG storefront across Shramvati.",
      nameLabel: "Full Name",
      namePlaceholder: "e.g. Rohan Kulkarni",
      phoneLabel: "10-Digit Mobile Number",
      phonePlaceholder: "e.g. 9823012345",
      businessLabel: "Business / Organization (optional)",
      businessPlaceholder: "e.g. Deccan Craft Retail",
      addressLabel: "City / Delivery Address (optional)",
      addressPlaceholder: "e.g. Shivajinagar, Pune",
      submitBtn: "Create Account & Browse SHGs",
      submittingBtn: "Creating account…",
      emptyNameError: "Please enter your full name.",
      invalidPhoneError: "Please enter a valid 10-digit Indian mobile number.",
      failedError: "Could not create your buyer account right now.",
      independentNote: "Independent buyer account — order from any SHG without joining one group.",
    },
    storefront: {
      eyebrow: "Public SHG Storefront",
      subtitle: "Send a bulk order request directly to this SHG. Quotes are checked against fair daily wages and member capacity.",
      copyLink: "Copy Storefront Link",
      copiedLink: "Link Copied",
      scanQr: "Scan QR to share",
      moqLabel: "MOQ",
      perUnit: "per unit",
      orderBtn: "Request Bulk Order",
      emptyCatalog: "This SHG has not published any active catalog items yet.",
      modalTitle: "Request Bulk Order",
      quantityLabel: "Quantity",
      deadlineLabel: "Target Deadline",
      buyerNameLabel: "Buyer Name",
      contactLabel: "Phone or Email",
      deliveryAddressLabel: "Delivery Address",
      budgetLabel: "Approx. Total Budget (INR, optional)",
      photoUrlLabel: "Reference Photo URL (optional)",
      uploadPhotoLabel: "Upload Reference Image",
      removePhotoBtn: "Remove",
      photoUploadHint: "PNG/JPG/WebP up to 2 MB (optional)",
      profileSyncedNote: "Pre-filled from your Buyer Profile",
      notesLabel: "Specs / Delivery Notes",
      sendRequestBtn: "Send Order Request",
      sendingBtn: "Sending Request…",
      cancelBtn: "Cancel",
      successTitle: "Order request sent",
      successBody: "The SHG leader will review capacity and fair wage costing and respond with a quote.",
      notFound: "This SHG storefront could not be found.",
    },
    placeOrder: {
      eyebrow: "Direct Bulk Order",
      title: "Place a Bulk Order",
      subtitle: "Choose an SHG and describe your product, quantity, deadline, and budget. Every request runs an automatic capacity and wage-floor pre-check.",
      selectShgLabel: "Select SHG Storefront",
      itemLabel: "Product / Item Name",
      categoryLabel: "Category",
      submitBtn: "Submit Order Request",
    },
    myOrders: {
      eyebrow: "Buyer Order Tracker",
      title: "My Orders & Quotes",
      subtitle: "Track quote responses, live production milestones, QC proof photos, and receipts.",
      emptyTitle: "No orders placed yet",
      emptyBody: "Browse an SHG storefront or place a custom bulk order to track it here.",
      acceptQuoteBtn: "Accept Quote",
      declineQuoteBtn: "Decline",
      payNowBtn: "Pay / View Ledger",
      viewLiveBtn: "Live Progress & QC",
      quoteOffered: "Quoted Total",
      advanceTerms: "Advance Terms",
      proposedDeadline: "Proposed Deadline",
      qcProofCount: "QC Proof Photos",
    },
    payments: {
      eyebrow: "Buyer Payment Ledger",
      title: "Payments & Receipts",
      subtitle: "Pay advance or balance via zero-fee UPI QR + 12-digit UTR proof, or use a payment link when enabled.",
      totalOrder: "Order Total",
      paidSoFar: "Paid So Far",
      balanceDue: "Balance Due",
      upiSectionTitle: "Pay via UPI QR & Submit 12-Digit UTR",
      utrLabel: "12-Digit UTR / Reference",
      utrPlaceholder: "e.g. 432891024567",
      amountLabel: "Amount Paid (INR)",
      screenshotLabel: "Screenshot Proof URL (optional)",
      submitProofBtn: "Submit UTR Proof",
      awaitingVerification: "Awaiting leader verification",
      razorpayUnavailable: "Online payment link is not configured for this SHG — use zero-fee UPI QR above.",
      openPaymentLink: "Open Razorpay Payment Link",
      receiptsTitle: "Verified Receipts",
      noReceipts: "No verified receipts yet.",
      downloadReceipt: "Print / Save Receipt",
      emptyTitle: "No payment ledgers yet",
      emptyBody: "Accepted orders with finalized quotes appear here for advance and balance payments.",
    },
    catalogManage: {
      eyebrow: "Leader Workspace",
      title: "Public SHG Storefront & Catalog",
      subtitle: "Publish products with MOQs and fair price ranges, toggle availability, and share your public link or QR code.",
      storefrontCardTitle: "Share Your Public Storefront",
      copyLinkBtn: "Copy Link",
      copiedBtn: "Copied",
      openPublicBtn: "Preview Storefront",
      addItemTitle: "Add Catalog Item",
      editItemTitle: "Edit Catalog Item",
      itemTitleLabel: "Product Name",
      categoryLabel: "Category",
      descriptionLabel: "Description",
      moqLabel: "MOQ (Minimum Qty)",
      minPriceLabel: "Min Price (₹/unit)",
      maxPriceLabel: "Max Price (₹/unit)",
      photosLabel: "Sample Photo URLs (one per line)",
      saveBtn: "Save Item",
      cancelEditBtn: "Cancel Edit",
      activeLabel: "Visible",
      pausedLabel: "Paused",
      editBtn: "Edit",
      deleteBtn: "Delete",
      emptyCatalog: "No catalog items yet. Add your first product above to go live.",
    },
    incoming: {
      eyebrow: "Leader Inbox",
      title: "Incoming Order Requests",
      subtitle: "Every direct buyer and storefront request includes an automatic capacity and wage-floor pre-check before you respond.",
      emptyTitle: "No incoming order requests",
      emptyBody: "Share your public storefront link or QR code to receive direct bulk order requests.",
      precheckTitle: "AI Agent Pre-Check Summary",
      capacityLabel: "Member Capacity Check",
      wageFloorLabel: "Wage-Floor & Cost Check",
      intakeLabel: "Intake Summary",
      advisoryNote: "Pre-check estimates are advisory. Confirm exact material and daily wage costs in the Fair-Cost Calculator.",
      acceptQuoteBtn: "Review in Fair-Cost & Accept",
      counterQuoteBtn: "Send Counter-Quote",
      declineBtn: "Decline",
      quoteTotalLabel: "Quote Total (INR)",
      advancePctLabel: "Advance % (optional, e.g. 30)",
      proposedDeadlineLabel: "Proposed Deadline",
      reasonLabel: "Reason / Note",
      confirmActionBtn: "Confirm",
      cancelBtn: "Cancel",
      conflictWarning: "Self-SHG Order: Group Quorum review is required before finalizing.",
    },
    receivables: {
      eyebrow: "Leader Finance",
      title: "Buyer Receivables Ledger",
      subtitle: "Exact-paise tracking of advance payments, pending balances, UPI UTR verification, and automatic Gate 3 unlock.",
      searchPlaceholder: "Search buyer, contact, or order…",
      filterAll: "All Statuses",
      totalReceivable: "Total Order Value",
      totalCollected: "Total Collected",
      pendingProofs: "Pending UTR Proofs",
      cols: {
        buyer: "Buyer Name",
        contact: "Contact",
        orderQty: "Order & Qty",
        total: "Total Amount",
        advancePaid: "Advance Paid",
        balance: "Balance Pending",
        status: "Payment Status",
        proof: "Proof / UTR",
      },
      confirmUtrBtn: "Verify & Confirm",
      viewProofBtn: "Preview Proof",
      partialLinkBtn: "Partial Link",
      fullLinkBtn: "Full Link",
      emptyBody: "Accepted orders with finalized quotes appear here for payment tracking.",
      razorpayDisabledHint: "Razorpay keys not configured — use UPI QR + UTR verification.",
    },
  },
  mr: {
    nav: {
      browseShgs: "बचत गट पहा",
      placeOrder: "ऑर्डर द्या",
      myOrders: "माझ्या ऑर्डर्स",
      payments: "पेमेंट्स",
      catalog: "कॅटलॉग",
      activeOrdersTab: "सक्रिय ऑर्डर्स",
      incomingRequestsTab: "आलेल्या विनंत्या",
      receivablesTab: "खरेदीदार येणे",
      back: "मागे",
      backToBuyerWorkspace: "खरेदीदार विभागात परत",
      backToCatalog: "कॅटलॉगकडे परत",
      backToDashboard: "डॅशबोर्डवर परत",
      backToMyOrders: "माझ्या ऑर्डर्सवर परत",
      backToOrders: "ऑर्डर्सवर परत",
      signInOrSwitch: "लॉगिन / भूमिका बदला",
    },
    categories: {
      all: "सर्व प्रकार",
      garments: "वस्त्रे आणि शिलाई",
      food: "अन्नपदार्थ आणि मसाले",
      food_products: "अन्नपदार्थ आणि मसाले",
      handicrafts: "हस्तकला आणि गृहसजावट",
      bags_packaging: "पिशव्या आणि इको-पॅकेजिंग",
      handloom_textiles: "हातमाग आणि कापड",
      personal_care: "वैयक्तिक निगा आणि हर्बल",
      festive_gifting: "सण आणि कॉर्पोरेट भेटवस्तू",
      other: "इतर",
    },
    customCategoryLabel: "इतर प्रकारचे नाव",
    customCategoryPlaceholder: "उदा. मातीचे दिवे, पितळी वस्तू",
    paymentStatuses: {
      unpaid: "थकीत",
      advance_paid: "अ‍ॅडव्हान्स जमा",
      balance_due: "उर्वरित रक्कम बाकी",
      fully_paid: "पूर्ण भरले",
    },
    requestStatuses: {
      incoming: "तपासणी बाकी",
      quote_ready: "कोटेशन तयार",
      counter_quote_sent: "काउंटर-कोट पाठवला",
      declined: "नाकारले",
      buyer_accepted: "कोटेशन मंजूर",
      buyer_declined: "कोटेशन नाकारले",
    },
    buyerProfile: {
      heading: "खरेदीदार प्रोफाइल",
      subheading: "तुमची संस्था, डिलिव्हरी पत्ता आणि खरेदीदार खात्याची माहिती सांभाळा.",
      roleBadge: "सत्यापित खरेदीदार खाते",
      identityTitle: "व्यवसाय आणि संपर्क माहिती",
      displayNameLabel: "खरेदीदाराचे नाव",
      businessNameLabel: "व्यवसाय / संस्थेचे नाव",
      businessNamePlaceholder: "उदा. सह्याद्री रिटेल कंपनी",
      phoneLabel: "मोबाईल नंबर",
      emailLabel: "ईमेल पत्ता",
      emailPlaceholder: "उदा. orders@company.com",
      deliveryAddressLabel: "डीफॉल्ट डिलिव्हरी पत्ता",
      deliveryAddressPlaceholder: "रस्ता, शहर, राज्य, पिन कोड",
      gstLabel: "GST / बिल क्रमांक (ऐच्छिक)",
      gstPlaceholder: "उदा. 27AABCU9603R1ZM",
      saveBtn: "खरेदीदार प्रोफाइल जतन करा",
      savingBtn: "जतन होत आहे…",
      savedNote: "खरेदीदार प्रोफाइल जतन झाले.",
      statsTitle: "ऑर्डर सारांश",
      activeOrders: "सक्रिय ऑर्डर्स",
      totalSpent: "एकूण भरलेली रक्कम",
      pendingBalance: "बाकी रक्कम",
      savedShgsTitle: "जतन केलेले बचत गट",
      noSavedShgs: "अजून कोणताही बचत गट जतन केलेला नाही.",
      browseShgsCta: "बचत गट पहा",
      languageTitle: "पसंतीची भाषा",
      switchRoleCta: "भूमिका बदला",
      logoutCta: "लॉगआउट",
    },
    browse: {
      eyebrow: "श्रमवती खरेदीदार कार्यक्षेत्र",
      title: "बचत गट स्टोअरफ्रंट पहा",
      subtitle: "महिला बचत गटांची उत्पादने पहा, MOQ व दर तपासा आणि थेट बल्क ऑर्डर द्या.",
      searchPlaceholder: "बचत गट, शहर किंवा उत्पादनानुसार शोधा…",
      itemsCount: "उत्पादने",
      membersCount: "सदस्य",
      viewStorefront: "स्टोअरफ्रंट उघडा",
      saveShg: "जतन करा",
      savedShg: "जतन केले",
      emptyTitle: "जुळणारा बचत गट आढळला नाही",
      emptyBody: "शोध बदलून पुन्हा प्रयत्न करा.",
      placeDirectCta: "थेट बल्क ऑर्डर द्या",
      myOrdersCta: "माझ्या ऑर्डर्स पहा",
      recommendedHeading: "तुमच्यासाठी शिफारस केलेले",
      nearYouBadge: "तुमच्या जवळ",
      matchesNeedsBadge: "तुमच्या गरजेनुसार",
      noItemsYetBadge: "नवीन गट · कस्टम ऑर्डर स्वीकारतो",
    },
    buyerAuth: {
      signInTab: "खरेदीदार साइन इन",
      createAccountTab: "खरेदीदार खाते तयार करा",
      heading: "तुमचे स्वतंत्र खरेदीदार खाते तयार करा",
      subtitle: "कोणत्याही आमंत्रण कोडची गरज नाही. कोणत्याही बचत गटाकडे ऑर्डर द्या.",
      nameLabel: "पूर्ण नाव",
      namePlaceholder: "उदा. रोहन कुलकर्णी",
      phoneLabel: "१०-अंकी मोबाईल नंबर",
      phonePlaceholder: "उदा. 9823012345",
      businessLabel: "व्यवसाय / संस्था (ऐच्छिक)",
      businessPlaceholder: "उदा. डेक्कन क्राफ्ट रिटेल",
      addressLabel: "शहर / डिलिव्हरी पत्ता (ऐच्छिक)",
      addressPlaceholder: "उदा. शिवाजीनगर, पुणे",
      submitBtn: "खाते तयार करा व बचत गट पहा",
      submittingBtn: "खाते तयार होत आहे…",
      emptyNameError: "कृपया तुमचे पूर्ण नाव टाका.",
      invalidPhoneError: "कृपया वैध १०-अंकी मोबाईल नंबर टाका.",
      failedError: "सध्या खाते तयार करता आले नाही.",
      independentNote: "स्वतंत्र खरेदीदार खाते — एकाच गटाशी जोडलेले नाही.",
    },
    storefront: {
      eyebrow: "सार्वजनिक बचत गट स्टोअरफ्रंट",
      subtitle: "या गटाला थेट बल्क ऑर्डर विनंती पाठवा. दर व क्षमता तपासणीनंतर कोटेशन दिले जाईल.",
      copyLink: "स्टोअरफ्रंट लिंक कॉपी करा",
      copiedLink: "लिंक कॉपी झाली",
      scanQr: "QR स्कॅन करा",
      moqLabel: "MOQ",
      perUnit: "प्रति नग",
      orderBtn: "ऑर्डर विनंती पाठवा",
      emptyCatalog: "या बचत गटाने अजून उत्पादने जोडलेली नाहीत.",
      modalTitle: "बल्क ऑर्डर विनंती",
      quantityLabel: "संख्या",
      deadlineLabel: "अंतिम तारीख",
      buyerNameLabel: "खरेदीदाराचे नाव",
      contactLabel: "फोन किंवा ईमेल",
      deliveryAddressLabel: "डिलिव्हरी पत्ता",
      budgetLabel: "अंदाजे बजेट (₹, ऐच्छिक)",
      photoUrlLabel: "नमुना फोटो लिंक (ऐच्छिक)",
      uploadPhotoLabel: "नमुना फोटो अपलोड करा",
      removePhotoBtn: "काढा",
      photoUploadHint: "PNG/JPG/WebP कमाल 2 MB (ऐच्छिक)",
      profileSyncedNote: "तुमच्या खरेदीदार प्रोफाइलमधून भरलेले",
      notesLabel: "तपशील / डिलिव्हरी सूचना",
      sendRequestBtn: "विनंती पाठवा",
      sendingBtn: "पाठवत आहे…",
      cancelBtn: "रद्द करा",
      successTitle: "ऑर्डर विनंती पाठवली",
      successBody: "गट प्रमुख क्षमता आणि योग्य मजुरी तपासून कोटेशन पाठवतील.",
      notFound: "हे स्टोअरफ्रंट सापडले नाही.",
    },
    placeOrder: {
      eyebrow: "थेट बल्क ऑर्डर",
      title: "नवीन बल्क ऑर्डर द्या",
      subtitle: "बचत गट निवडा आणि वस्तू, संख्या, तारीख व बजेट भरा.",
      selectShgLabel: "बचत गट निवडा",
      itemLabel: "उत्पादनाचे नाव",
      categoryLabel: "प्रकार",
      submitBtn: "ऑर्डर विनंती पाठवा",
    },
    myOrders: {
      eyebrow: "खरेदीदार ऑर्डर ट्रॅकर",
      title: "माझ्या ऑर्डर्स आणि कोटेशन्स",
      subtitle: "कोटेशन प्रतिसाद, उत्पादन प्रगती, QC फोटो आणि पावत्या पहा.",
      emptyTitle: "अजून कोणतीही ऑर्डर नाही",
      emptyBody: "बचत गट स्टोअरफ्रंटवरून पहिली ऑर्डर द्या.",
      acceptQuoteBtn: "कोटेशन मंजूर करा",
      declineQuoteBtn: "नाकारा",
      payNowBtn: "पेमेंट / लेजर पहा",
      viewLiveBtn: "थेट प्रगती व QC",
      quoteOffered: "दिलेले कोटेशन",
      advanceTerms: "अ‍ॅडव्हान्स अट",
      proposedDeadline: "सुचवलेली तारीख",
      qcProofCount: "QC पुरावा फोटो",
    },
    payments: {
      eyebrow: "खरेदीदार पेमेंट लेजर",
      title: "पेमेंट्स आणि पावत्या",
      subtitle: "UPI QR + १२-अंकी UTR पुराव्यासह अ‍ॅडव्हान्स किंवा उर्वरित रक्कम भरा.",
      totalOrder: "एकूण रक्कम",
      paidSoFar: "आत्तापर्यंत भरले",
      balanceDue: "बाकी रक्कम",
      upiSectionTitle: "UPI QR ने पेमेंट करा आणि १२-अंकी UTR नोंदवा",
      utrLabel: "१२-अंकी UTR क्रमांक",
      utrPlaceholder: "उदा. 432891024567",
      amountLabel: "भरलेली रक्कम (₹)",
      screenshotLabel: "स्क्रीनशॉट URL (ऐच्छिक)",
      submitProofBtn: "UTR पुरावा पाठवा",
      awaitingVerification: "प्रमुखांच्या पडताळणीची प्रतीक्षा",
      razorpayUnavailable: "ऑनलाइन पेमेंट लिंक सुरू नाही — वरील UPI QR वापरा.",
      openPaymentLink: "Razorpay लिंक उघडा",
      receiptsTitle: "सत्यापित पावत्या",
      noReceipts: "अजून सत्यापित पावत्या नाहीत.",
      downloadReceipt: "पावती प्रिंट / सेव्ह करा",
      emptyTitle: "अजून पेमेंट लेजर नाही",
      emptyBody: "मंजूर ऑर्डर्सचे पेमेंट येथे दिसेल.",
    },
    catalogManage: {
      eyebrow: "प्रमुख कार्यक्षेत्र",
      title: "सार्वजनिक स्टोअरफ्रंट व कॅटलॉग",
      subtitle: "उत्पादने जोडा, चालू/बंद करा आणि सार्वजनिक लिंक किंवा QR शेअर करा.",
      storefrontCardTitle: "तुमचे सार्वजनिक स्टोअरफ्रंट शेअर करा",
      copyLinkBtn: "लिंक कॉपी",
      copiedBtn: "कॉपी झाले",
      openPublicBtn: "स्टोअरफ्रंट पहा",
      addItemTitle: "नवीन उत्पादन जोडा",
      editItemTitle: "उत्पादन बदला",
      itemTitleLabel: "उत्पादनाचे नाव",
      categoryLabel: "प्रकार",
      descriptionLabel: "वर्णन",
      moqLabel: "किमान संख्या (MOQ)",
      minPriceLabel: "किमान दर (₹/नग)",
      maxPriceLabel: "कमाल दर (₹/नग)",
      photosLabel: "फोटो URL (प्रत्येक ओळीवर एक)",
      saveBtn: "उत्पादन जतन करा",
      cancelEditBtn: "रद्द करा",
      activeLabel: "सक्रिय",
      pausedLabel: "बंद",
      editBtn: "बदला",
      deleteBtn: "काढा",
      emptyCatalog: "अजून कोणतेही उत्पादन नाही.",
    },
    incoming: {
      eyebrow: "प्रमुख इनबॉक्स",
      title: "आलेल्या ऑर्डर विनंत्या",
      subtitle: "प्रत्येक विनंतीसाठी क्षमता आणि किमान मजुरीची स्वयंचलित प्राथमिक तपासणी.",
      emptyTitle: "कोणत्याही नवीन विनंत्या नाहीत",
      emptyBody: "तुमची स्टोअरफ्रंट लिंक शेअर करून ऑर्डर विनंत्या मिळवा.",
      precheckTitle: "AI एजंट प्राथमिक तपासणी",
      capacityLabel: "सदस्य क्षमता तपासणी",
      wageFloorLabel: "मजुरी आणि खर्च तपासणी",
      intakeLabel: "तपशील सारांश",
      advisoryNote: "हा सल्ला प्राथमिक आहे; अचूक खर्च फेअर-कॉस्ट कॅल्क्युलेटरमध्ये तपासा.",
      acceptQuoteBtn: "खर्च तपासा व मंजूर करा",
      counterQuoteBtn: "काउंटर-कोट पाठवा",
      declineBtn: "नाकारा",
      quoteTotalLabel: "कोटेशन रक्कम (₹)",
      advancePctLabel: "अ‍ॅडव्हान्स % (उदा. 30)",
      proposedDeadlineLabel: "सुचवलेली तारीख",
      reasonLabel: "कारण / टीप",
      confirmActionBtn: "निश्चित करा",
      cancelBtn: "रद्द करा",
      conflictWarning: "स्वतःच्या गटाची ऑर्डर: समूह मंजुरी आवश्यक आहे.",
    },
    receivables: {
      eyebrow: "प्रमुख वित्त",
      title: "खरेदीदार येणे लेजर",
      subtitle: "अ‍ॅडव्हान्स, बाकी रक्कम, UTR पडताळणी आणि स्वयंचलित गेट ३ अनलॉक.",
      searchPlaceholder: "खरेदीदार किंवा ऑर्डर शोधा…",
      filterAll: "सर्व स्थिती",
      totalReceivable: "एकूण ऑर्डर मूल्य",
      totalCollected: "एकूण जमा",
      pendingProofs: "प्रलंबित UTR पुरावे",
      cols: {
        buyer: "खरेदीदाराचे नाव",
        contact: "संपर्क",
        orderQty: "ऑर्डर व संख्या",
        total: "एकूण रक्कम",
        advancePaid: "अ‍ॅडव्हान्स जमा",
        balance: "बाकी रक्कम",
        status: "पेमेंट स्थिती",
        proof: "पुरावा / UTR",
      },
      confirmUtrBtn: "पडताळून मंजूर करा",
      viewProofBtn: "पुरावा पहा",
      partialLinkBtn: "अंशतः लिंक",
      fullLinkBtn: "पूर्ण लिंक",
      emptyBody: "मंजूर ऑर्डर्सची पेमेंट माहिती येथे दिसेल.",
      razorpayDisabledHint: "Razorpay की सेट नाही — UPI QR + UTR वापरा.",
    },
  },
  hi: {
    nav: {
      browseShgs: "SHG देखें",
      placeOrder: "ऑर्डर दें",
      myOrders: "मेरे ऑर्डर",
      payments: "भुगतान",
      catalog: "कैटलॉग",
      activeOrdersTab: "सक्रिय ऑर्डर",
      incomingRequestsTab: "आने वाले अनुरोध",
      receivablesTab: "खरीदार बकाया",
      back: "पीछे",
      backToBuyerWorkspace: "खरीदार कार्यक्षेत्र पर लौटें",
      backToCatalog: "कैटलॉग पर लौटें",
      backToDashboard: "डैशबोर्ड पर लौटें",
      backToMyOrders: "मेरे ऑर्डर पर लौटें",
      backToOrders: "ऑर्डर पर लौटें",
      signInOrSwitch: "लॉगिन / भूमिका बदलें",
    },
    categories: {
      all: "सभी श्रेणियां",
      garments: "वस्त्र और सिलाई",
      food: "खाद्य उत्पाद और मसाले",
      food_products: "खाद्य उत्पाद और मसाले",
      handicrafts: "हस्तशिल्प और गृह सज्जा",
      bags_packaging: "बैग और इको-पैकेजिंग",
      handloom_textiles: "हथकरघा और कपड़ा",
      personal_care: "पर्सनल केयर और हर्बल",
      festive_gifting: "त्यौहार और कॉर्पोरेट गिफ्टिंग",
      other: "अन्य",
    },
    customCategoryLabel: "कस्टम श्रेणी",
    customCategoryPlaceholder: "जैसे मिट्टी के दीये, पीतल कलाकृति",
    paymentStatuses: {
      unpaid: "अवैतनिक",
      advance_paid: "एडवांस प्राप्त",
      balance_due: "शेष भुगतान बाकी",
      fully_paid: "पूर्ण भुगतान",
    },
    requestStatuses: {
      incoming: "समीक्षा बाकी",
      quote_ready: "कोटेशन तैयार",
      counter_quote_sent: "काउंटर-कोट भेजा गया",
      declined: "अस्वीकृत",
      buyer_accepted: "कोटेशन स्वीकृत",
      buyer_declined: "कोटेशन अस्वीकृत",
    },
    buyerProfile: {
      heading: "खरीदार प्रोफ़ाइल",
      subheading: "अपनी संस्था, डिलीवरी पता और खरीदार खाते का विवरण संभालें।",
      roleBadge: "सत्यापित खरीदार खाता",
      identityTitle: "व्यवसाय एवं संपर्क विवरण",
      displayNameLabel: "खरीदार का नाम",
      businessNameLabel: "व्यवसाय / संस्था का नाम",
      businessNamePlaceholder: "जैसे सह्याद्री रिटेल कंपनी",
      phoneLabel: "मोबाइल नंबर",
      emailLabel: "ईमेल पता",
      emailPlaceholder: "जैसे orders@company.com",
      deliveryAddressLabel: "डिफ़ॉल्ट डिलीवरी पता",
      deliveryAddressPlaceholder: "सड़क, शहर, राज्य, पिन कोड",
      gstLabel: "GST / इनवॉइस नंबर (वैकल्पिक)",
      gstPlaceholder: "जैसे 27AABCU9603R1ZM",
      saveBtn: "खरीदार प्रोफ़ाइल सहेजें",
      savingBtn: "सहेजा जा रहा है…",
      savedNote: "खरीदार प्रोफ़ाइल सहेजी गई।",
      statsTitle: "ऑर्डर सारांश",
      activeOrders: "सक्रिय ऑर्डर",
      totalSpent: "कुल भुगतान",
      pendingBalance: "शेष राशि",
      savedShgsTitle: "सहेजे गए SHG",
      noSavedShgs: "अभी कोई SHG सहेजा नहीं गया है।",
      browseShgsCta: "SHG देखें",
      languageTitle: "पसंदीदा भाषा",
      switchRoleCta: "भूमिका बदलें",
      logoutCta: "लॉगआउट",
    },
    browse: {
      eyebrow: "श्रमवती खरीदार कार्यक्षेत्र",
      title: "SHG स्टोरफ्रंट देखें",
      subtitle: "महिला स्वयं सहायता समूहों के उत्पाद देखें और सीधे बल्क ऑर्डर भेजें।",
      searchPlaceholder: "SHG नाम, शहर या उत्पाद से खोजें…",
      itemsCount: "उत्पाद",
      membersCount: "सदस्य",
      viewStorefront: "स्टोरफ्रंट खोलें",
      saveShg: "सहेजें",
      savedShg: "सहेजा गया",
      emptyTitle: "कोई SHG नहीं मिला",
      emptyBody: "खोज बदलकर फिर से प्रयास करें।",
      placeDirectCta: "कस्टम बल्क ऑर्डर दें",
      myOrdersCta: "मेरे ऑर्डर देखें",
      recommendedHeading: "आपके लिए सुझाए गए",
      nearYouBadge: "आपके पास",
      matchesNeedsBadge: "आपकी ज़रूरत के अनुसार",
      noItemsYetBadge: "नया SHG · कस्टम ऑर्डर उपलब्ध",
    },
    buyerAuth: {
      signInTab: "खरीदार साइन इन",
      createAccountTab: "खरीदार खाता बनाएं",
      heading: "अपना स्वतंत्र खरीदार खाता बनाएं",
      subtitle: "किसी SHG इनवाइट कोड की ज़रूरत नहीं। किसी भी SHG से ऑर्डर करें।",
      nameLabel: "पूरा नाम",
      namePlaceholder: "उदा. रोहन कुलकर्णी",
      phoneLabel: "10 अंकों का मोबाइल नंबर",
      phonePlaceholder: "उदा. 9823012345",
      businessLabel: "व्यवसाय / संस्था (वैकल्पिक)",
      businessPlaceholder: "उदा. डेक्कन क्राफ्ट रिटेल",
      addressLabel: "शहर / डिलीवरी पता (वैकल्पिक)",
      addressPlaceholder: "उदा. शिवाजीनगर, पुणे",
      submitBtn: "खाता बनाएं और SHG देखें",
      submittingBtn: "खाता बन रहा है…",
      emptyNameError: "कृपया अपना पूरा नाम लिखें।",
      invalidPhoneError: "कृपया सही 10 अंकों का मोबाइल नंबर डालें।",
      failedError: "अभी खाता नहीं बनाया जा सका।",
      independentNote: "स्वतंत्र खरीदार खाता — किसी एक समूह से बंधा नहीं।",
    },
    storefront: {
      eyebrow: "सार्वजनिक SHG स्टोरफ्रंट",
      subtitle: "इस समूह को सीधे बल्क ऑर्डर अनुरोध भेजें।",
      copyLink: "स्टोरफ्रंट लिंक कॉपी करें",
      copiedLink: "लिंक कॉपी हुई",
      scanQr: "QR स्कैन करें",
      moqLabel: "MOQ",
      perUnit: "प्रति इकाई",
      orderBtn: "ऑर्डर अनुरोध भेजें",
      emptyCatalog: "इस समूह ने अभी कोई सक्रिय उत्पाद नहीं जोड़ा है।",
      modalTitle: "बल्क ऑर्डर अनुरोध",
      quantityLabel: "मात्रा",
      deadlineLabel: "अंतिम तिथि",
      buyerNameLabel: "खरीदार का नाम",
      contactLabel: "फोन या ईमेल",
      deliveryAddressLabel: "डिलीवरी पता",
      budgetLabel: "अनुमानित बजट (₹, वैकल्पिक)",
      photoUrlLabel: "संदर्भ फोटो URL (वैकल्पिक)",
      uploadPhotoLabel: "संदर्भ इमेज अपलोड करें",
      removePhotoBtn: "हटाएं",
      photoUploadHint: "PNG/JPG/WebP अधिकतम 2 MB (वैकल्पिक)",
      profileSyncedNote: "आपकी खरीदार प्रोफ़ाइल से स्वतः भरा गया",
      notesLabel: "विवरण / डिलीवरी नोट्स",
      sendRequestBtn: "अनुरोध भेजें",
      sendingBtn: "भेजा जा रहा है…",
      cancelBtn: "रद्द करें",
      successTitle: "ऑर्डर अनुरोध भेजा गया",
      successBody: "समूह प्रमुख क्षमता और उचित लागत जांचकर कोटेशन भेजेंगे।",
      notFound: "यह स्टोरफ्रंट नहीं मिला।",
    },
    placeOrder: {
      eyebrow: "सीधा बल्क ऑर्डर",
      title: "नया बल्क ऑर्डर दें",
      subtitle: "SHG चुनें और उत्पाद, मात्रा, समय-सीमा और बजट भरें।",
      selectShgLabel: "SHG चुनें",
      itemLabel: "उत्पाद का नाम",
      categoryLabel: "श्रेणी",
      submitBtn: "ऑर्डर अनुरोध भेजें",
    },
    myOrders: {
      eyebrow: "खरीदार ऑर्डर ट्रैकर",
      title: "मेरे ऑर्डर और कोटेशन",
      subtitle: "कोटेशन, लाइव उत्पादन प्रगति, QC फोटो और रसीदें देखें।",
      emptyTitle: "अभी कोई ऑर्डर नहीं है",
      emptyBody: "पहला ऑर्डर देने के लिए किसी SHG स्टोरफ्रंट पर जाएं।",
      acceptQuoteBtn: "कोटेशन स्वीकार करें",
      declineQuoteBtn: "अस्वीकार करें",
      payNowBtn: "भुगतान / लेजर देखें",
      viewLiveBtn: "लाइव प्रगति और QC",
      quoteOffered: "कोटेशन राशि",
      advanceTerms: "एडवांस शर्त",
      proposedDeadline: "प्रस्तावित तिथि",
      qcProofCount: "QC प्रमाण फोटो",
    },
    payments: {
      eyebrow: "खरीदार भुगतान लेजर",
      title: "भुगतान और रसीदें",
      subtitle: "UPI QR + 12-अंकीय UTR प्रमाण से एडवांस या शेष भुगतान करें।",
      totalOrder: "कुल राशि",
      paidSoFar: "अब तक भुगतान",
      balanceDue: "शेष राशि",
      upiSectionTitle: "UPI QR से भुगतान करें और 12-अंकीय UTR दर्ज करें",
      utrLabel: "12-अंकीय UTR संख्या",
      utrPlaceholder: "जैसे 432891024567",
      amountLabel: "भुगतान राशि (₹)",
      screenshotLabel: "स्क्रीनशॉट URL (वैकल्पिक)",
      submitProofBtn: "UTR प्रमाण जमा करें",
      awaitingVerification: "समूह प्रमुख सत्यापन की प्रतीक्षा",
      razorpayUnavailable: "ऑनलाइन भुगतान लिंक कॉन्फ़िगर नहीं है — ऊपर UPI QR उपयोग करें।",
      openPaymentLink: "Razorpay लिंक खोलें",
      receiptsTitle: "सत्यापित रसीदें",
      noReceipts: "अभी कोई सत्यापित रसीद नहीं है।",
      downloadReceipt: "रसीद प्रिंट / सहेजें",
      emptyTitle: "अभी कोई भुगतान लेजर नहीं",
      emptyBody: "स्वीकृत ऑर्डरों का भुगतान यहां दिखाई देगा।",
    },
    catalogManage: {
      eyebrow: "प्रमुख कार्यक्षेत्र",
      title: "सार्वजनिक स्टोरफ्रंट और कैटलॉग",
      subtitle: "उत्पाद जोड़ें, चालू/बंद करें और सार्वजनिक लिंक या QR साझा करें।",
      storefrontCardTitle: "अपना सार्वजनिक स्टोरफ्रंट साझा करें",
      copyLinkBtn: "लिंक कॉपी",
      copiedBtn: "कॉपी हुआ",
      openPublicBtn: "स्टोरफ्रंट देखें",
      addItemTitle: "नया उत्पाद जोड़ें",
      editItemTitle: "उत्पाद संपादित करें",
      itemTitleLabel: "उत्पाद का नाम",
      categoryLabel: "श्रेणी",
      descriptionLabel: "विवरण",
      moqLabel: "न्यूनतम मात्रा (MOQ)",
      minPriceLabel: "न्यूनतम दर (₹/इकाई)",
      maxPriceLabel: "अधिकतम दर (₹/इकाई)",
      photosLabel: "फोटो URL (प्रति पंक्ति एक)",
      saveBtn: "उत्पाद सहेजें",
      cancelEditBtn: "रद्द करें",
      activeLabel: "सक्रिय",
      pausedLabel: "बंद",
      editBtn: "संपादित करें",
      deleteBtn: "हटाएं",
      emptyCatalog: "अभी कोई उत्पाद नहीं है।",
    },
    incoming: {
      eyebrow: "प्रमुख इनबॉक्स",
      title: "आने वाले ऑर्डर अनुरोध",
      subtitle: "हर अनुरोध पर क्षमता और न्यूनतम मजदूरी की स्वचालित प्राथमिक जांच।",
      emptyTitle: "कोई नया अनुरोध नहीं",
      emptyBody: "ऑर्डर प्राप्त करने के लिए अपनी स्टोरफ्रंट लिंक साझा करें।",
      precheckTitle: "AI एजेंट प्राथमिक जांच",
      capacityLabel: "सदस्य क्षमता जांच",
      wageFloorLabel: "मजदूरी और लागत जांच",
      intakeLabel: "विवरण सारांश",
      advisoryNote: "यह प्राथमिक अनुमान है; सटीक लागत फेयर-कॉस्ट कैलकुलेटर में जांचें।",
      acceptQuoteBtn: "लागत जांचें और स्वीकार करें",
      counterQuoteBtn: "काउंटर-कोट भेजें",
      declineBtn: "अस्वीकार करें",
      quoteTotalLabel: "कोटेशन राशि (₹)",
      advancePctLabel: "एडवांस % (जैसे 30)",
      proposedDeadlineLabel: "प्रस्तावित तिथि",
      reasonLabel: "कारण / नोट",
      confirmActionBtn: "पुष्टि करें",
      cancelBtn: "रद्द करें",
      conflictWarning: "स्वयं के समूह का ऑर्डर: समूह कोरम समीक्षा आवश्यक है।",
    },
    receivables: {
      eyebrow: "प्रमुख वित्त",
      title: "खरीदार बकाया लेजर",
      subtitle: "एडवांस, शेष राशि, UTR सत्यापन और स्वचालित गेट 3 अनलॉक।",
      searchPlaceholder: "खरीदार या ऑर्डर खोजें…",
      filterAll: "सभी स्थितियां",
      totalReceivable: "कुल ऑर्डर मूल्य",
      totalCollected: "कुल प्राप्त",
      pendingProofs: "लंबित UTR प्रमाण",
      cols: {
        buyer: "खरीदार का नाम",
        contact: "संपर्क",
        orderQty: "ऑर्डर व मात्रा",
        total: "कुल राशि",
        advancePaid: "एडवांस जमा",
        balance: "शेष राशि",
        status: "भुगतान स्थिति",
        proof: "प्रमाण / UTR",
      },
      confirmUtrBtn: "सत्यापित करें",
      viewProofBtn: "प्रमाण देखें",
      partialLinkBtn: "आंशिक लिंक",
      fullLinkBtn: "पूर्ण लिंक",
      emptyBody: "स्वीकृत ऑर्डरों का भुगतान विवरण यहां दिखेगा।",
      razorpayDisabledHint: "Razorpay की कॉन्फ़िगर नहीं — UPI QR + UTR उपयोग करें।",
    },
  },
  kn: {
    nav: {
      browseShgs: "SHG ಗಳನ್ನು ನೋಡಿ",
      placeOrder: "ಆರ್ಡರ್ ನೀಡಿ",
      myOrders: "ನನ್ನ ಆರ್ಡರ್‌ಗಳು",
      payments: "ಪಾವತಿಗಳು",
      catalog: "ಕ್ಯಾಟಲಾಗ್",
      activeOrdersTab: "ಸಕ್ರಿಯ ಆರ್ಡರ್‌ಗಳು",
      incomingRequestsTab: "ಬಂದ ವಿನಂತಿಗಳು",
      receivablesTab: "ಖರೀದಿದಾರರ ಬಾಕಿ",
      back: "ಹಿಂದೆ",
      backToBuyerWorkspace: "ಖರೀದಿದಾರ ಕಾರ್ಯಕ್ಷೇತ್ರಕ್ಕೆ ಹಿಂತಿರುಗಿ",
      backToCatalog: "ಕ್ಯಾಟಲಾಗ್‌ಗೆ ಹಿಂತಿರುಗಿ",
      backToDashboard: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ಗೆ ಹಿಂತಿರುಗಿ",
      backToMyOrders: "ನನ್ನ ಆರ್ಡರ್‌ಗಳಿಗೆ ಹಿಂತಿರುಗಿ",
      backToOrders: "ಆರ್ಡರ್‌ಗಳಿಗೆ ಹಿಂತಿರುಗಿ",
      signInOrSwitch: "ಸೈನ್ ಇನ್ / ಪಾತ್ರ ಬದಲಿಸಿ",
    },
    categories: {
      all: "ಎಲ್ಲಾ ವರ್ಗಗಳು",
      garments: "ಬಟ್ಟೆಗಳು ಮತ್ತು ಹೊಲಿಗೆ",
      food: "ಆಹಾರ ಉತ್ಪನ್ನಗಳು ಮತ್ತು ಮಸಾಲೆ",
      food_products: "ಆಹಾರ ಉತ್ಪನ್ನಗಳು ಮತ್ತು ಮಸಾಲೆ",
      handicrafts: "ಹಸ್ತಕಲೆ ಮತ್ತು ಮನೆ ಅಲಂಕಾರ",
      bags_packaging: "ಚೀಲಗಳು ಮತ್ತು ಇಕೋ-ಪ್ಯಾಕೇಜಿಂಗ್",
      handloom_textiles: "ಕೈಮಗ್ಗ ಮತ್ತು ಜವಳಿ",
      personal_care: "ವೈಯಕ್ತಿಕ ಆರೈಕೆ ಮತ್ತು ಹರ್ಬಲ್",
      festive_gifting: "ಹಬ್ಬ ಮತ್ತು ಕಾರ್ಪೊರೇಟ್ ಗಿಫ್ಟಿಂಗ್",
      other: "ಇತರೆ",
    },
    customCategoryLabel: "ಕಸ್ಟಮ್ ವರ್ಗ",
    customCategoryPlaceholder: "ಉದಾ. ಮಣ್ಣಿನ ದೀಪಗಳು",
    paymentStatuses: {
      unpaid: "ಪಾವತಿಸಿಲ್ಲ",
      advance_paid: "ಮುಂಗಡ ಪಾವತಿ",
      balance_due: "ಉಳಿದ ಮೊತ್ತ ಬಾಕಿ",
      fully_paid: "ಪೂರ್ಣ ಪಾವತಿ",
    },
    requestStatuses: {
      incoming: "ಪರಿಶೀಲನೆ ಬಾಕಿ",
      quote_ready: "ಕೋಟೇಶನ್ ಸಿದ್ಧ",
      counter_quote_sent: "ಕೌಂಟರ್-ಕೋಟ್ ಕಳುಹಿಸಲಾಗಿದೆ",
      declined: "ತಿರಸ್ಕರಿಸಲಾಗಿದೆ",
      buyer_accepted: "ಕೋಟೇಶನ್ ಒಪ್ಪಲಾಗಿದೆ",
      buyer_declined: "ಕೋಟೇಶನ್ ತಿರಸ್ಕರಿಸಲಾಗಿದೆ",
    },
    buyerProfile: {
      heading: "ಖರೀದಿದಾರರ ಪ್ರೊಫೈಲ್",
      subheading: "ನಿಮ್ಮ ಸಂಸ್ಥೆಯ ವಿವರಗಳು, ವಿತರಣಾ ವಿಳಾಸ ಮತ್ತು ಖರೀದಿದಾರರ ಖಾತೆಯನ್ನು ನಿರ್ವಹಿಸಿ.",
      roleBadge: "ಖರೀದಿದಾರರ ಖಾತೆ",
      identityTitle: "ವ್ಯಾಪಾರ ಮತ್ತು ಸಂಪರ್ಕ ವಿವರಗಳು",
      displayNameLabel: "ಖರೀದಿದಾರರ ಹೆಸರು",
      businessNameLabel: "ವ್ಯಾಪಾರ / ಸಂಸ್ಥೆಯ ಹೆಸರು",
      businessNamePlaceholder: "ಉದಾ. ಸಹ್ಯಾದ್ರಿ ರೀಟೇಲ್ ಕಂಪನಿ",
      phoneLabel: "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ",
      emailLabel: "ಇಮೇಲ್ ವಿಳಾಸ",
      emailPlaceholder: "ಉದಾ. orders@company.com",
      deliveryAddressLabel: "ವಿತರಣಾ ವಿಳಾಸ",
      deliveryAddressPlaceholder: "ಬೀದಿ, ನಗರ, ರಾಜ್ಯ, ಪಿನ್ ಕೋಡ್",
      gstLabel: "GST / ಇನ್‌ವಾಯ್ಸ್ ಸಂಖ್ಯೆ (ಐಚ್ಛಿಕ)",
      gstPlaceholder: "ಉದಾ. 27AABCU9603R1ZM",
      saveBtn: "ಪ್ರೊಫೈಲ್ ಉಳಿಸಿ",
      savingBtn: "ಉಳಿಸಲಾಗುತ್ತಿದೆ…",
      savedNote: "ಖರೀದಿದಾರರ ಪ್ರೊಫೈಲ್ ಉಳಿಸಲಾಗಿದೆ.",
      statsTitle: "ಆರ್ಡರ್ ಸಾರಾಂಶ",
      activeOrders: "ಸಕ್ರಿಯ ಆರ್ಡರ್‌ಗಳು",
      totalSpent: "ಒಟ್ಟು ಪಾವತಿ",
      pendingBalance: "ಬಾಕಿ ಮೊತ್ತ",
      savedShgsTitle: "ಉಳಿಸಿದ SHG ಗಳು",
      noSavedShgs: "ಇನ್ನೂ ಯಾವುದೇ SHG ಉಳಿಸಿಲ್ಲ.",
      browseShgsCta: "SHG ಗಳನ್ನು ನೋಡಿ",
      languageTitle: "ಭಾಷೆ",
      switchRoleCta: "ಪಾತ್ರ ಬದಲಾಯಿಸಿ",
      logoutCta: "ಲಾಗ್‌ಔಟ್",
    },
    browse: {
      eyebrow: "ಶ್ರಮವತಿ ಖರೀದಿದಾರರ ವೇದಿಕೆ",
      title: "SHG ಸ್ಟೋರ್‌ಫ್ರಂಟ್‌ಗಳನ್ನು ನೋಡಿ",
      subtitle: "ಮಹಿಳಾ ಸ್ವ-ಸಹಾಯ ಗುಂಪುಗಳ ಉತ್ಪನ್ನಗಳನ್ನು ನೋಡಿ ಮತ್ತು ನೇರ ಬಲ್ಕ್ ಆರ್ಡರ್ ನೀಡಿ.",
      searchPlaceholder: "SHG ಹೆಸರು, ನಗರ ಅಥವಾ ಉತ್ಪನ್ನ ಹುಡುಕಿ…",
      itemsCount: "ಉತ್ಪನ್ನಗಳು",
      membersCount: "ಸದಸ್ಯರು",
      viewStorefront: "ಸ್ಟೋರ್‌ಫ್ರಂಟ್ ತೆರೆಯಿರಿ",
      saveShg: "ಉಳಿಸಿ",
      savedShg: "ಉಳಿಸಲಾಗಿದೆ",
      emptyTitle: "ಯಾವುದೇ SHG ಕಂಡುಬಂದಿಲ್ಲ",
      emptyBody: "ಹುಡುಕಾಟವನ್ನು ಬದಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
      placeDirectCta: "ಬಲ್ಕ್ ಆರ್ಡರ್ ನೀಡಿ",
      myOrdersCta: "ನನ್ನ ಆರ್ಡರ್‌ಗಳು",
      recommendedHeading: "ನಿಮಗಾಗಿ ಶಿಫಾರಸು",
      nearYouBadge: "ನಿಮ್ಮ ಹತ್ತಿರ",
      matchesNeedsBadge: "ನಿಮ್ಮ ಅಗತ್ಯಕ್ಕೆ ತಕ್ಕಂತೆ",
      noItemsYetBadge: "ಹೊಸ SHG · ಕಸ್ಟಮ್ ಆರ್ಡರ್‌ಗಳು",
    },
    buyerAuth: {
      signInTab: "ಖರೀದಿದಾರ ಸೈನ್ ಇನ್",
      createAccountTab: "ಖರೀದಿದಾರ ಖಾತೆ ರಚಿಸಿ",
      heading: "ನಿಮ್ಮ ಸ್ವತಂತ್ರ ಖರೀದಿದಾರ ಖಾತೆ ರಚಿಸಿ",
      subtitle: "ಯಾವುದೇ ಆಮಂತ್ರಣ ಕೋಡ್ ಅಗತ್ಯವಿಲ್ಲ. ಯಾವುದೇ SHG ಯಿಂದ ಆರ್ಡರ್ ಮಾಡಿ.",
      nameLabel: "ಪೂರ್ಣ ಹೆಸರು",
      namePlaceholder: "ಉದಾ. ರೋಹನ್ ಕುಲಕರ್ಣಿ",
      phoneLabel: "10 ಅಂಕಿಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ",
      phonePlaceholder: "ಉದಾ. 9823012345",
      businessLabel: "ವ್ಯಾಪಾರ / ಸಂಸ್ಥೆ (ಐಚ್ಛಿಕ)",
      businessPlaceholder: "ಉದಾ. ಡೆಕ್ಕನ್ ಕ್ರಾಫ್ಟ್ ರಿಟೇಲ್",
      addressLabel: "ನಗರ / ವಿತರಣಾ ವಿಳಾಸ (ಐಚ್ಛಿಕ)",
      addressPlaceholder: "ಉದಾ. ಶಿವಾಜಿನಗರ, ಪುಣೆ",
      submitBtn: "ಖಾತೆ ರಚಿಸಿ ಮತ್ತು SHG ನೋಡಿ",
      submittingBtn: "ಖಾತೆ ರಚಿಸಲಾಗುತ್ತಿದೆ…",
      emptyNameError: "ದಯವಿಟ್ಟು ಪೂರ್ಣ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.",
      invalidPhoneError: "ಮಾನ್ಯವಾದ 10 ಅಂಕಿಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ.",
      failedError: "ಖಾತೆ ರಚಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
      independentNote: "ಸ್ವತಂತ್ರ ಖರೀದಿದಾರ ಖಾತೆ — ಒಂದೇ ಗುಂಪಿಗೆ ಸೀಮಿತವಲ್ಲ.",
    },
    storefront: {
      eyebrow: "ಸಾರ್ವಜನಿಕ SHG ಸ್ಟೋರ್‌ಫ್ರಂಟ್",
      subtitle: "ಈ ಗುಂಪಿಗೆ ನೇರ ಬಲ್ಕ್ ಆರ್ಡರ್ ವಿನಂತಿಯನ್ನು ಕಳುಹಿಸಿ.",
      copyLink: "ಲಿಂಕ್ ಕಾಪಿ ಮಾಡಿ",
      copiedLink: "ಲಿಂಕ್ ಕಾಪಿ ಆಗಿದೆ",
      scanQr: "QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ",
      moqLabel: "MOQ",
      perUnit: "ಪ್ರತಿ ಘಟಕ",
      orderBtn: "ಆರ್ಡರ್ ವಿನಂತಿ ಕಳುಹಿಸಿ",
      emptyCatalog: "ಈ ಗುಂಪು ಇನ್ನೂ ಉತ್ಪನ್ನಗಳನ್ನು ಸೇರಿಸಿಲ್ಲ.",
      modalTitle: "ಬಲ್ಕ್ ಆರ್ಡರ್ ವಿನಂತಿ",
      quantityLabel: "ಪ್ರಮಾಣ",
      deadlineLabel: "ಗಡುವು ದಿನಾಂಕ",
      buyerNameLabel: "ಖರೀದಿದಾರರ ಹೆಸರು",
      contactLabel: "ಫೋನ್ ಅಥವಾ ಇಮೇಲ್",
      deliveryAddressLabel: "ವಿತರಣಾ ವಿಳಾಸ",
      budgetLabel: "ಅಂದಾಜು ಬಜೆಟ್ (₹, ಐಚ್ಛಿಕ)",
      photoUrlLabel: "ಉಲ್ಲೇಖ ಫೋಟೋ URL",
      uploadPhotoLabel: "ಉಲ್ಲೇಖ ಚಿತ್ರ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ",
      removePhotoBtn: "ತೆಗೆದುಹಾಕಿ",
      photoUploadHint: "PNG/JPG/WebP ಗರಿಷ್ಠ 2 MB",
      profileSyncedNote: "ನಿಮ್ಮ ಖರೀದಿದಾರ ಪ್ರೊಫೈಲ್‌ನಿಂದ ತುಂಬಲಾಗಿದೆ",
      notesLabel: "ವಿತರಣಾ ಸೂಚನೆಗಳು",
      sendRequestBtn: "ವಿನಂತಿ ಕಳುಹಿಸಿ",
      sendingBtn: "ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ…",
      cancelBtn: "ರದ್ದುಮಾಡಿ",
      successTitle: "ವಿನಂತಿ ಕಳುಹಿಸಲಾಗಿದೆ",
      successBody: "ಗುಂಪಿನ ನಾಯಕಿ ಪರಿಶೀಲಿಸಿ ಕೋಟೇಶನ್ ಕಳುಹಿಸುತ್ತಾರೆ.",
      notFound: "ಈ ಸ್ಟೋರ್‌ಫ್ರಂಟ್ ಕಂಡುಬಂದಿಲ್ಲ.",
    },
    placeOrder: {
      eyebrow: "ನೇರ ಬಲ್ಕ್ ಆರ್ಡರ್",
      title: "ಹೊಸ ಬಲ್ಕ್ ಆರ್ಡರ್ ನೀಡಿ",
      subtitle: "SHG ಆಯ್ಕೆಮಾಡಿ, ಉತ್ಪನ್ನ, ಪ್ರಮಾಣ, ಗಡುವು ಮತ್ತು ಬಜೆಟ್ ನಮೂದಿಸಿ.",
      selectShgLabel: "SHG ಆಯ್ಕೆಮಾಡಿ",
      itemLabel: "ಉತ್ಪನ್ನದ ಹೆಸರು",
      categoryLabel: "ವರ್ಗ",
      submitBtn: "ವಿನಂತಿ ಸಲ್ಲಿಸಿ",
    },
    myOrders: {
      eyebrow: "ಖರೀದಿದಾರರ ಆರ್ಡರ್ ಟ್ರ್ಯಾಕರ್",
      title: "ನನ್ನ ಆರ್ಡರ್‌ಗಳು ಮತ್ತು ಕೋಟೇಶನ್‌ಗಳು",
      subtitle: "ಕೋಟೇಶನ್, ಉತ್ಪಾದನಾ ಪ್ರಗತಿ, QC ಫೋಟೋಗಳು ಮತ್ತು ರಸೀದಿಗಳನ್ನು ನೋಡಿ.",
      emptyTitle: "ಇನ್ನೂ ಯಾವುದೇ ಆರ್ಡರ್‌ಗಳಿಲ್ಲ",
      emptyBody: "ಮೊದಲ ಆರ್ಡರ್ ನೀಡಲು SHG ಸ್ಟೋರ್‌ಫ್ರಂಟ್ ನೋಡಿ.",
      acceptQuoteBtn: "ಒಪ್ಪಿಕೊಳ್ಳಿ",
      declineQuoteBtn: "ತಿರಸ್ಕರಿಸಿ",
      payNowBtn: "ಪಾವತಿ / ಲೆಡ್ಜರ್",
      viewLiveBtn: "ಲೈವ್ ಪ್ರಗತಿ",
      quoteOffered: "ಕೋಟೇಶನ್ ಮೊತ್ತ",
      advanceTerms: "ಮುಂಗಡ ನಿಯಮ",
      proposedDeadline: "ಪ್ರಸ್ತಾವಿತ ದಿನಾಂಕ",
      qcProofCount: "QC ಫೋಟೋಗಳು",
    },
    payments: {
      eyebrow: "ಪಾವತಿ ಲೆಡ್ಜರ್",
      title: "ಪಾವತಿಗಳು ಮತ್ತು ರಸೀದಿಗಳು",
      subtitle: "UPI QR + 12-ಅಂಕಿಯ UTR ಪುರಾವೆಯೊಂದಿಗೆ ಪಾವತಿಸಿ.",
      totalOrder: "ಒಟ್ಟು ಮೊತ್ತ",
      paidSoFar: "ಪಾವತಿಸಿದ ಮೊತ್ತ",
      balanceDue: "ಬಾಕಿ ಮೊತ್ತ",
      upiSectionTitle: "UPI QR ಪಾವತಿ & 12-ಅಂಕಿಯ UTR",
      utrLabel: "12-ಅಂಕಿಯ UTR ಸಂಖ್ಯೆ",
      utrPlaceholder: "ಉದಾ. 432891024567",
      amountLabel: "ಮೊತ್ತ (₹)",
      screenshotLabel: "ಸ್ಕ್ರೀನ್‌ಶಾಟ್ URL",
      submitProofBtn: "UTR ಸಲ್ಲಿಸಿ",
      awaitingVerification: "ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿದೆ",
      razorpayUnavailable: "ಆನ್‌ಲೈನ್ ಪಾವತಿ ಲಿಂಕ್ ಲಭ್ಯವಿಲ್ಲ — UPI QR ಬಳಸಿ.",
      openPaymentLink: "Razorpay ಲಿಂಕ್ ತೆರೆಯಿರಿ",
      receiptsTitle: "ರಸೀದಿಗಳು",
      noReceipts: "ಇನ್ನೂ ಯಾವುದೇ ರಸೀದಿಗಳಿಲ್ಲ.",
      downloadReceipt: "ರಸೀದಿ ಮುದ್ರಿಸಿ",
      emptyTitle: "ಇನ್ನೂ ಯಾವುದೇ ಪಾವತಿಗಳಿಲ್ಲ",
      emptyBody: "ಒಪ್ಪಿದ ಆರ್ಡರ್‌ಗಳ ಪಾವತಿಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.",
    },
    catalogManage: {
      eyebrow: "ನಾಯಕಿ ಕಾರ್ಯಕ್ಷೇತ್ರ",
      title: "ಸಾರ್ವಜನಿಕ ಸ್ಟೋರ್‌ಫ್ರಂಟ್ ಕ್ಯಾಟಲಾಗ್",
      subtitle: "ಉತ್ಪನ್ನಗಳನ್ನು ಸೇರಿಸಿ, ಬದಲಿಸಿ ಮತ್ತು ಲಿಂಕ್/QR ಹಂಚಿಕೊಳ್ಳಿ.",
      storefrontCardTitle: "ನಿಮ್ಮ ಸ್ಟೋರ್‌ಫ್ರಂಟ್ ಹಂಚಿಕೊಳ್ಳಿ",
      copyLinkBtn: "ಲಿಂಕ್ ಕಾಪಿ",
      copiedBtn: "ಕಾಪಿ ಆಗಿದೆ",
      openPublicBtn: "ಸ್ಟೋರ್‌ಫ್ರಂಟ್ ನೋಡಿ",
      addItemTitle: "ಹೊಸ ಉತ್ಪನ್ನ ಸೇರಿಸಿ",
      editItemTitle: "ಉತ್ಪನ್ನ ಬದಲಿಸಿ",
      itemTitleLabel: "ಉತ್ಪನ್ನದ ಹೆಸರು",
      categoryLabel: "ವರ್ಗ",
      descriptionLabel: "ವಿವರಣೆ",
      moqLabel: "MOQ",
      minPriceLabel: "ಕನಿಷ್ಠ ಬೆಲೆ (₹)",
      maxPriceLabel: "ಗರಿಷ್ಠ ಬೆಲೆ (₹)",
      photosLabel: "ಫೋಟೋ URL ಗಳು",
      saveBtn: "ಉಳಿಸಿ",
      cancelEditBtn: "ರದ್ದುಮಾಡಿ",
      activeLabel: "ಸಕ್ರಿಯ",
      pausedLabel: "ಸ್ಥಗಿತ",
      editBtn: "ತಿದ್ದುಪಡಿ",
      deleteBtn: "ಅಳಿಸಿ",
      emptyCatalog: "ಇನ್ನೂ ಉತ್ಪನ್ನಗಳಿಲ್ಲ.",
    },
    incoming: {
      eyebrow: "ನಾಯಕಿ ಇನ್‌ಬಾಕ್ಸ್",
      title: "ಬಂದ ಆರ್ಡರ್ ವಿನಂತಿಗಳು",
      subtitle: "AI ಸಾಮರ್ಥ್ಯ ಮತ್ತು ಕೂಲಿ ಪರಿಶೀಲನೆಯೊಂದಿಗೆ ಪ್ರತಿ ವಿನಂತಿ.",
      emptyTitle: "ಹೊಸ ವಿನಂತಿಗಳಿಲ್ಲ",
      emptyBody: "ಆರ್ಡರ್ ಪಡೆಯಲು ಸ್ಟೋರ್‌ಫ್ರಂಟ್ ಲಿಂಕ್ ಹಂಚಿಕೊಳ್ಳಿ.",
      precheckTitle: "AI ಪೂರ್ವ-ಪರಿಶೀಲನೆ",
      capacityLabel: "ಸದಸ್ಯರ ಸಾಮರ್ಥ್ಯ",
      wageFloorLabel: "ಕನಿಷ್ಠ ಕೂಲಿ ಪರಿಶೀಲನೆ",
      intakeLabel: "ವಿನಂತಿ ಸಾರಾಂಶ",
      advisoryNote: "ಫೇರ್-ಕಾಸ್ಟ್ ಕ್ಯಾಲ್ಕುಲೇಟರ್‌ನಲ್ಲಿ ನಿಖರ ವೆಚ್ಚ ಪರಿಶೀಲಿಸಿ.",
      acceptQuoteBtn: "ವೆಚ್ಚ ಪರಿಶೀಲಿಸಿ & ಒಪ್ಪಿ",
      counterQuoteBtn: "ಕೌಂಟರ್-ಕೋಟ್",
      declineBtn: "ತಿರಸ್ಕರಿಸಿ",
      quoteTotalLabel: "ಕೋಟೇಶನ್ ಮೊತ್ತ (₹)",
      advancePctLabel: "ಮುಂಗಡ %",
      proposedDeadlineLabel: "ಪ್ರಸ್ತಾವಿತ ದಿನಾಂಕ",
      reasonLabel: "ಕಾರಣ / ಟಿಪ್ಪಣಿ",
      confirmActionBtn: "ದೃಢೀಕರಿಸಿ",
      cancelBtn: "ರದ್ದುಮಾಡಿ",
      conflictWarning: "ಸ್ವ-SHG ಆರ್ಡರ್: ಗುಂಪಿನ ಅನುಮೋದನೆ ಅಗತ್ಯ.",
    },
    receivables: {
      eyebrow: "ಹಣಕಾಸು",
      title: "ಖರೀದಿದಾರರ ಬಾಕಿ ಲೆಡ್ಜರ್",
      subtitle: "ಮುಂಗಡ, ಬಾಕಿ, UTR ಪರಿಶೀಲನೆ ಮತ್ತು ಗೇಟ್ 3 ಅನ್‌ಲಾಕ್.",
      searchPlaceholder: "ಖರೀದಿದಾರ ಅಥವಾ ಆರ್ಡರ್ ಹುಡುಕಿ…",
      filterAll: "ಎಲ್ಲಾ ಸ್ಥಿತಿಗಳು",
      totalReceivable: "ಒಟ್ಟು ಮೌಲ್ಯ",
      totalCollected: "ಸಂಗ್ರಹಿಸಿದ ಮೊತ್ತ",
      pendingProofs: "ಬಾಕಿ UTR ಪುರಾವೆ",
      cols: {
        buyer: "ಖರೀದಿದಾರ",
        contact: "ಸಂಪರ್ಕ",
        orderQty: "ಆರ್ಡರ್ & ಪ್ರಮಾಣ",
        total: "ಒಟ್ಟು",
        advancePaid: "ಮುಂಗಡ",
        balance: "ಬಾಕಿ",
        status: "ಸ್ಥಿತಿ",
        proof: "ಪುರಾವೆ / UTR",
      },
      confirmUtrBtn: "ದೃಢೀಕರಿಸಿ",
      viewProofBtn: "ಪುರಾವೆ ನೋಡಿ",
      partialLinkBtn: "ಭಾಗಶಃ ಲಿಂಕ್",
      fullLinkBtn: "ಪೂರ್ಣ ಲಿಂಕ್",
      emptyBody: "ಒಪ್ಪಿದ ಆರ್ಡರ್‌ಗಳ ಪಾವತಿಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.",
      razorpayDisabledHint: "Razorpay ಲಭ್ಯವಿಲ್ಲ — UPI QR + UTR ಬಳಸಿ.",
    },
  },
};

export function getBuyerCopy(locale: string): BuyerFeatureCopy {
  if (locale === "mr" || locale === "hi" || locale === "kn") {
    return BUYER_COPY_MAP[locale];
  }
  return BUYER_COPY_MAP.en;
}
