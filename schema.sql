-- =====================================================================
-- AI Crisis Intelligence & Master Strategy
-- MySQL Database Schema + Mumbai "Demo / Simulated" Seed Data
-- =====================================================================

CREATE DATABASE IF NOT EXISTS ai_crisis_intelligence
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE ai_crisis_intelligence;

-- 1. Incidents table
CREATE TABLE IF NOT EXISTS incidents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(150) NOT NULL,
  incident_type VARCHAR(50) NOT NULL,
  area VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  people_affected INT NOT NULL DEFAULT 0,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  severity ENUM('High', 'Medium', 'Low') NOT NULL DEFAULT 'Medium',
  risk_reason VARCHAR(255) NOT NULL DEFAULT '',
  status ENUM('Active', 'Contained', 'Resolved') NOT NULL DEFAULT 'Active',
  priority_score INT NOT NULL DEFAULT 0,
  ai_summary TEXT,
  ai_source VARCHAR(20) NOT NULL DEFAULT 'fallback',
  is_demo TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 2. Relief resources inventory
CREATE TABLE IF NOT EXISTS resources (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  category VARCHAR(50) NOT NULL,
  unit VARCHAR(30) NOT NULL,
  total_quantity INT NOT NULL,
  available_quantity INT NOT NULL,
  low_stock_threshold INT NOT NULL DEFAULT 10,
  location VARCHAR(150) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 3. AI-suggested action plans (Authority Approval Gate)
CREATE TABLE IF NOT EXISTS action_plans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  incident_id INT NOT NULL,
  step_order INT NOT NULL,
  action_title VARCHAR(150) NOT NULL,
  action_detail TEXT NOT NULL,
  recommended_resource_id INT NULL,
  recommended_quantity INT NOT NULL DEFAULT 0,
  status ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
  approved_by VARCHAR(100) NULL,
  approved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  FOREIGN KEY (recommended_resource_id) REFERENCES resources(id) ON DELETE SET NULL
);

-- 4. Approved resource allocations audit trail
CREATE TABLE IF NOT EXISTS allocations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  incident_id INT NOT NULL,
  resource_id INT NOT NULL,
  action_plan_id INT NULL,
  quantity_allocated INT NOT NULL,
  allocated_by VARCHAR(100) NOT NULL,
  notes VARCHAR(255) NULL,
  allocated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  FOREIGN KEY (resource_id) REFERENCES resources(id) ON DELETE CASCADE,
  FOREIGN KEY (action_plan_id) REFERENCES action_plans(id) ON DELETE SET NULL
);

-- 5. Activity timeline log
CREATE TABLE IF NOT EXISTS activity_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  incident_id INT NULL,
  event_type VARCHAR(30) NOT NULL DEFAULT 'info',
  message VARCHAR(300) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE SET NULL
);

-- =====================================================================
-- SEED DATA (Labeled Demo / Simulated - Mumbai)
-- Run once on a fresh database
-- =====================================================================

INSERT INTO resources (id, name, category, unit, total_quantity, available_quantity, low_stock_threshold, location)
VALUES
  (1, 'Emergency Food Packs', 'Food', 'packs', 2000, 1450, 500, 'BMC Central Depot, Byculla'),
  (2, 'Drinking Water Reserves', 'Water', 'L', 12000, 6800, 3000, 'Bhandup Filtration Hub'),
  (3, 'Emergency Medical Kits', 'Medicines', 'kits', 200, 38, 50, 'KEM Hospital Reserve'),
  (4, 'NDRF / SDRF Rescue Teams', 'Rescue Teams', 'teams', 12, 7, 4, 'Andheri & Kurla Staging'),
  (5, 'Emergency Response Vehicles', 'Vehicles', 'vehicles', 18, 4, 5, 'Dadar Fleet Yard')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO incidents (id, title, incident_type, area, description, people_affected, latitude, longitude, severity, risk_reason, status, priority_score, ai_summary, ai_source, is_demo)
VALUES
  (1, 'Severe Flood - Kurla East', 'Flood', 'Kurla', 'Mithi River overflowed after sustained heavy rainfall. Ground-floor homes near Kamani and Bail Bazaar are submerged up to 3.5 ft; arterial road traffic halted.', 850, 19.0728, 72.8826, 'High', 'High affected population (850) with severe floodwater intrusion near river basin.', 'Active', 83, 'Critical urban flooding in Kurla East affecting ~850 residents along the Mithi corridor. Immediate priorities are boat-assisted evacuation, drinking water distribution, and medical triage.', 'fallback', 1),
  (2, 'Waterlogging Surge - Sion Circle', 'Flood', 'Sion', 'Heavy tidal lock combined with intense rain caused 2.8 ft standing water across Sion Circle and Gandhi Market. Emergency ambulances facing detour delays.', 620, 19.0434, 72.8633, 'High', 'Critical transport corridor blocked with 620 commuters and residents affected.', 'Active', 75, 'Sion Circle waterlogging is disrupting a primary north-south emergency corridor. Stage mobile pumps, clear drains, and maintain water/first-aid readiness.', 'fallback', 1),
  (3, 'Commercial Building Fire - Lower Parel', 'Fire', 'Lower Parel', 'Smoke and active flame reported on the 4th floor of a mid-rise commercial wing. Occupants evacuating via north stairwell; adjacent lanes congested.', 150, 18.9977, 72.8376, 'High', 'Active structural fire poses immediate life-safety and toxic smoke inhalation hazard.', 'Active', 58, 'Active commercial fire in Lower Parel requiring rapid containment, smoke-zone perimeter, and burn/respiratory triage readiness. Medical kit reserves are low.', 'fallback', 1),
  (4, 'Subway Flood - Andheri West', 'Flood', 'Andheri', 'Andheri subway flooded to ~2 ft following cloudburst. East-West road movement diverted via Gokhale Bridge; nearby shops experiencing seepage.', 280, 19.1197, 72.8464, 'Medium', 'Moderate localized flooding impacting 280 people with manageable diversion routes.', 'Active', 43, 'Localized flooding at Andheri Subway causing commuter congestion. Barricade submerged entry points, deploy support vehicles, and prepare aid if rain persists.', 'fallback', 1),
  (5, 'Minor Slope Landslide - Bhandup Hills', 'Landslide', 'Bhandup', 'Loose boulders and mudslide shifted along a retaining wall edge near hillside homes. No casualties reported; precautionary evacuation advisory issued.', 45, 19.1456, 72.9378, 'Low', 'Localized slope instability affecting 45 residents with no active entrapment.', 'Active', 20, 'Low-scale hillside landslide in Bhandup requiring visual slope monitoring, tarpaulin covering, and precautionary shelter readiness.', 'fallback', 1)
ON DUPLICATE KEY UPDATE title = VALUES(title);

INSERT INTO action_plans (incident_id, step_order, action_title, action_detail, recommended_resource_id, recommended_quantity, status)
VALUES
  (1, 1, 'Deploy Rescue Teams to Bail Bazaar', 'Prioritize elderly, children, and ground-floor residents trapped near river embankment.', 4, 2, 'Pending'),
  (1, 2, 'Dispatch Drinking Water Tankers', 'Establish two clean water points at Kurla Nehru Nagar municipal shelter.', 2, 1200, 'Pending'),
  (1, 3, 'Release Emergency Food Packs', 'Distribute ready-to-eat ration kits to evacuated households inside relief schools.', 1, 250, 'Pending'),
  (2, 1, 'Route Emergency Vehicles & Pumps', 'Deploy response vehicles with portable dewatering pumps around Gandhi Market.', 5, 2, 'Pending'),
  (2, 2, 'Stage First-Aid & Medical Kits', 'Position medical supplies near Sion Hospital approach road for stranded travelers.', 3, 12, 'Pending'),
  (3, 1, 'Dispatch Fire & Rescue Team', 'Support ladder evacuation and sweep upper floors for trapped personnel.', 4, 1, 'Pending'),
  (3, 2, 'Allocate Trauma & Smoke-Care Kits', 'Reserve burn dressings and oxygen-support kits at triage tent.', 3, 10, 'Pending'),
  (4, 1, 'Assign Traffic & Relief Vehicle', 'Assist barricading and shuttle elderly commuters around submerged subway.', 5, 1, 'Pending'),
  (5, 1, 'Distribute Precautionary Food Packs', 'Provide dry rations to households shifted temporarily to community hall.', 1, 60, 'Pending');

INSERT INTO allocations (incident_id, resource_id, quantity_allocated, allocated_by, notes)
VALUES
  (1, 2, 1000, 'BMC Disaster Cell', 'Initial emergency hydration dispatch (simulated)');

INSERT INTO activity_logs (incident_id, event_type, message)
VALUES
  (3, 'incident', 'High-severity building fire reported at Lower Parel commercial wing.'),
  (1, 'approval', 'Approved 1,000 L Drinking Water dispatch to Severe Flood - Kurla East.'),
  (NULL, 'ai', 'Rule-based risk analysis generated priority scores for 5 active Mumbai zones.'),
  (NULL, 'resource', 'LOW STOCK WARNING: Emergency Medical Kits (38/50) and Response Vehicles (4/5).'),
  (2, 'incident', 'Waterlogging alert raised at Sion Circle affecting 620 people.');
