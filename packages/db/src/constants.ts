export const DEMO_PASSWORD = "VeriWard!Demo2026";

export const SEED_IDS = {
  tenants: {
    meridian: "11111111-1111-4111-8111-111111111111",
    harborview: "22222222-2222-4222-8222-222222222222",
  },
  users: {
    meridianOwner: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    meridianAdmin: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
    meridianAuditor: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3",
    meridianMember: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4",
    harborviewOwner: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
    harborviewMember: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
  },
  vendors: {
    clearScan: "33333333-3333-4333-8333-333333333331",
    apexBilling: "33333333-3333-4333-8333-333333333332",
    novaLab: "44444444-4444-4444-8444-444444444441",
    pulseSms: "44444444-4444-4444-8444-444444444442",
  },
  controls: {
    meridianHipaa: "55555555-5555-4555-8555-555555555551",
    meridianSoc2: "55555555-5555-4555-8555-555555555552",
    meridianBaa: "55555555-5555-4555-8555-555555555553",
    harborviewHipaa: "66666666-6666-4666-8666-666666666661",
    harborviewSoc2: "66666666-6666-4666-8666-666666666662",
  },
  evidence: {
    meridianEv1: "77777777-7777-4777-8777-777777777771",
    meridianEv2: "77777777-7777-4777-8777-777777777772",
    harborviewEv1: "88888888-8888-4888-8888-888888888881",
  },
} as const;
