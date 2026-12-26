/**
 * Mumbai "Demo / Simulated" seed dataset.
 * Used for Phase 1 standalone UI preview and offline reference.
 * In Phase 2+, the backend MySQL database (schema.sql) serves live data.
 */
window.MOCK_DATA = {
  incidents: [
    {
      id: 1,
      title: "Severe Flood — Kurla East",
      incident_type: "Flood",
      area: "Kurla",
      description:
        "Mithi River overflowed after sustained heavy rainfall. Ground-floor homes near Kamani and Bail Bazaar are submerged up to 3.5 ft; arterial road traffic halted.",
      people_affected: 850,
      latitude: 19.0728,
      longitude: 72.8826,
      severity: "High",
      risk_reason: "High affected population (850) with severe floodwater intrusion near river basin.",
      status: "Active",
      priority_score: 83,
      score_breakdown: { severity: 45, people: 30, shortage: 8 },
      ai_summary:
        "Critical urban flooding in Kurla East affecting ~850 residents along the Mithi corridor. Immediate priorities are boat-assisted evacuation for stranded families, clean drinking water distribution, and medical triage for waterborne risk.",
      ai_source: "fallback",
      is_demo: true,
      created_at: new Date(Date.now() - 18 * 60000).toISOString(),
      action_plans: [
        {
          id: 101,
          incident_id: 1,
          step_order: 1,
          action_title: "Deploy Rescue Teams to Bail Bazaar",
          action_detail: "Prioritize elderly, children, and ground-floor residents trapped near river embankment.",
          recommended_resource_id: 4,
          recommended_resource_name: "NDRF / SDRF Rescue Teams",
          recommended_resource_unit: "teams",
          recommended_quantity: 2,
          status: "Pending",
          approved_by: null
        },
        {
          id: 102,
          incident_id: 1,
          step_order: 2,
          action_title: "Dispatch Drinking Water Tankers",
          action_detail: "Establish two clean water points at Kurla Nehru Nagar municipal shelter.",
          recommended_resource_id: 2,
          recommended_resource_name: "Drinking Water Reserves",
          recommended_resource_unit: "L",
          recommended_quantity: 1200,
          status: "Pending",
          approved_by: null
        },
        {
          id: 103,
          incident_id: 1,
          step_order: 3,
          action_title: "Release Emergency Food Packs",
          action_detail: "Distribute ready-to-eat ration kits to evacuated households inside relief schools.",
          recommended_resource_id: 1,
          recommended_resource_name: "Emergency Food Packs",
          recommended_resource_unit: "packs",
          recommended_quantity: 250,
          status: "Pending",
          approved_by: null
        }
      ]
    },
    {
      id: 2,
      title: "Waterlogging Surge — Sion Circle",
      incident_type: "Flood",
      area: "Sion",
      description:
        "Heavy tidal lock combined with intense rain caused 2.8 ft standing water across Sion Circle and Gandhi Market. Emergency ambulances facing detour delays.",
      people_affected: 620,
      latitude: 19.0434,
      longitude: 72.8633,
      severity: "High",
      risk_reason: "Critical transport corridor blocked with 620 commuters and residents affected.",
      status: "Active",
      priority_score: 75,
      score_breakdown: { severity: 45, people: 22, shortage: 8 },
      ai_summary:
        "Sion Circle waterlogging is disrupting a primary north-south emergency corridor. Clearing blocked drains, staging mobile pumps, and supplying drinking water and basic medical support are the immediate actions.",
      ai_source: "fallback",
      is_demo: true,
      created_at: new Date(Date.now() - 42 * 60000).toISOString(),
      action_plans: [
        {
          id: 201,
          incident_id: 2,
          step_order: 1,
          action_title: "Route Emergency Vehicles & Pumps",
          action_detail: "Deploy response vehicles with portable dewatering pumps around Gandhi Market.",
          recommended_resource_id: 5,
          recommended_resource_name: "Emergency Response Vehicles",
          recommended_resource_unit: "vehicles",
          recommended_quantity: 2,
          status: "Pending",
          approved_by: null
        },
        {
          id: 202,
          incident_id: 2,
          step_order: 2,
          action_title: "Stage First-Aid & Medical Kits",
          action_detail: "Position medical supplies near Sion Hospital approach road for stranded travelers.",
          recommended_resource_id: 3,
          recommended_resource_name: "Emergency Medical Kits",
          recommended_resource_unit: "kits",
          recommended_quantity: 12,
          status: "Pending",
          approved_by: null
        }
      ]
    },
    {
      id: 3,
      title: "Commercial Building Fire — Lower Parel",
      incident_type: "Fire",
      area: "Lower Parel",
      description:
        "Smoke and active flame reported on the 4th floor of a mid-rise commercial wing. Occupants evacuating via north stairwell; adjacent lanes congested.",
      people_affected: 150,
      latitude: 18.9977,
      longitude: 72.8376,
      severity: "High",
      risk_reason: "Active structural fire poses immediate life-safety and toxic smoke inhalation hazard.",
      status: "Active",
      priority_score: 58,
      score_breakdown: { severity: 45, people: 5, shortage: 8 },
      ai_summary:
        "Active commercial fire in Lower Parel requiring rapid containment, smoke-zone evacuation perimeter, and burn/respiratory triage readiness. Stock of medical kits is currently low and should be allocated cautiously.",
      ai_source: "fallback",
      is_demo: true,
      created_at: new Date(Date.now() - 12 * 60000).toISOString(),
      action_plans: [
        {
          id: 301,
          incident_id: 3,
          step_order: 1,
          action_title: "Dispatch Fire & Rescue Team",
          action_detail: "Support ladder evacuation and sweep upper floors for trapped personnel.",
          recommended_resource_id: 4,
          recommended_resource_name: "NDRF / SDRF Rescue Teams",
          recommended_resource_unit: "teams",
          recommended_quantity: 1,
          status: "Pending",
          approved_by: null
        },
        {
          id: 302,
          incident_id: 3,
          step_order: 2,
          action_title: "Allocate Trauma & Smoke-Care Kits",
          action_detail: "Reserve burn dressings and oxygen-support kits at triage tent.",
          recommended_resource_id: 3,
          recommended_resource_name: "Emergency Medical Kits",
          recommended_resource_unit: "kits",
          recommended_quantity: 10,
          status: "Pending",
          approved_by: null
        }
      ]
    },
    {
      id: 4,
      title: "Subway Flood — Andheri West",
      incident_type: "Flood",
      area: "Andheri",
      description:
        "Andheri subway flooded to ~2 ft following cloudburst. East-West road movement diverted via Gokhale Bridge; nearby shops experiencing seepage.",
      people_affected: 280,
      latitude: 19.1197,
      longitude: 72.8464,
      severity: "Medium",
      risk_reason: "Moderate localized flooding impacting 280 people with manageable diversion routes.",
      status: "Active",
      priority_score: 43,
      score_breakdown: { severity: 25, people: 10, shortage: 8 },
      ai_summary:
        "Localized flooding at Andheri Subway causing commuter congestion and minor property seepage. Barricade submerged entry points, deploy support vehicles, and prepare food/water aid if rainfall persists.",
      ai_source: "fallback",
      is_demo: true,
      created_at: new Date(Date.now() - 68 * 60000).toISOString(),
      action_plans: [
        {
          id: 401,
          incident_id: 4,
          step_order: 1,
          action_title: "Assign Traffic & Relief Vehicle",
          action_detail: "Assist barricading and shuttle elderly commuters around submerged subway.",
          recommended_resource_id: 5,
          recommended_resource_name: "Emergency Response Vehicles",
          recommended_resource_unit: "vehicles",
          recommended_quantity: 1,
          status: "Pending",
          approved_by: null
        }
      ]
    },
    {
      id: 5,
      title: "Minor Slope Landslide — Bhandup Hills",
      incident_type: "Landslide",
      area: "Bhandup",
      description:
        "Loose boulders and mudslide shifted along a retaining wall edge near hillside homes. No casualties reported; precautionary evacuation advisory issued.",
      people_affected: 45,
      latitude: 19.1456,
      longitude: 72.9378,
      severity: "Low",
      risk_reason: "Localized slope instability affecting 45 residents with no active entrapment.",
      status: "Active",
      priority_score: 20,
      score_breakdown: { severity: 10, people: 2, shortage: 8 },
      ai_summary:
        "Low-scale hillside landslide in Bhandup requiring visual slope monitoring, tarpaulin covering, and precautionary shelter readiness in case rain intensifies overnight.",
      ai_source: "fallback",
      is_demo: true,
      created_at: new Date(Date.now() - 110 * 60000).toISOString(),
      action_plans: [
        {
          id: 501,
          incident_id: 5,
          step_order: 1,
          action_title: "Distribute Precautionary Food Packs",
          action_detail: "Provide dry rations to households shifted temporarily to community hall.",
          recommended_resource_id: 1,
          recommended_resource_name: "Emergency Food Packs",
          recommended_resource_unit: "packs",
          recommended_quantity: 60,
          status: "Pending",
          approved_by: null
        }
      ]
    }
  ],

  resources: [
    {
      id: 1,
      name: "Emergency Food Packs",
      category: "Food",
      unit: "packs",
      total_quantity: 2000,
      available_quantity: 1450,
      low_stock_threshold: 500,
      location: "BMC Central Depot, Byculla",
      is_low_stock: false
    },
    {
      id: 2,
      name: "Drinking Water Reserves",
      category: "Water",
      unit: "L",
      total_quantity: 12000,
      available_quantity: 6800,
      low_stock_threshold: 3000,
      location: "Bhandup Filtration Hub",
      is_low_stock: false
    },
    {
      id: 3,
      name: "Emergency Medical Kits",
      category: "Medicines",
      unit: "kits",
      total_quantity: 200,
      available_quantity: 38,
      low_stock_threshold: 50,
      location: "KEM Hospital Reserve",
      is_low_stock: true
    },
    {
      id: 4,
      name: "NDRF / SDRF Rescue Teams",
      category: "Rescue Teams",
      unit: "teams",
      total_quantity: 12,
      available_quantity: 7,
      low_stock_threshold: 4,
      location: "Andheri & Kurla Staging",
      is_low_stock: false
    },
    {
      id: 5,
      name: "Emergency Response Vehicles",
      category: "Vehicles",
      unit: "vehicles",
      total_quantity: 18,
      available_quantity: 4,
      low_stock_threshold: 5,
      location: "Dadar Fleet Yard",
      is_low_stock: true
    }
  ],

  allocations: [
    {
      id: 1,
      incident_id: 1,
      incident_title: "Severe Flood — Kurla East",
      resource_id: 2,
      resource_name: "Drinking Water Reserves",
      unit: "L",
      quantity_allocated: 1000,
      allocated_by: "BMC Disaster Cell",
      notes: "Initial emergency hydration dispatch (simulated)",
      allocated_at: new Date(Date.now() - 15 * 60000).toISOString()
    }
  ],

  timeline: [
    {
      id: 1,
      event_type: "incident",
      message: "High-severity building fire reported at Lower Parel commercial wing.",
      created_at: new Date(Date.now() - 12 * 60000).toISOString()
    },
    {
      id: 2,
      event_type: "approval",
      message: "Approved 1,000 L Drinking Water dispatch to Severe Flood — Kurla East.",
      created_at: new Date(Date.now() - 15 * 60000).toISOString()
    },
    {
      id: 3,
      event_type: "ai",
      message: "Rule-based risk analysis generated priority scores for 5 active Mumbai zones.",
      created_at: new Date(Date.now() - 18 * 60000).toISOString()
    },
    {
      id: 4,
      event_type: "resource",
      message: "LOW STOCK WARNING: Emergency Medical Kits (38/50) and Response Vehicles (4/5).",
      created_at: new Date(Date.now() - 35 * 60000).toISOString()
    },
    {
      id: 5,
      event_type: "incident",
      message: "Waterlogging alert raised at Sion Circle affecting 620 people.",
      created_at: new Date(Date.now() - 42 * 60000).toISOString()
    }
  ]
};
