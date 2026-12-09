#!/usr/bin/env bash
# Yerel PostgreSQL'de migration + RLS testlerini çalıştırır (Supabase auth/storage taklit edilir).
# Kullanım: PGHOST=/tmp PGPORT=5544 PGUSER=pguser ./scripts/db-test.sh
set -euo pipefail
cd "$(dirname "$0")/../supabase"
dropdb --if-exists yaprak_test; createdb yaprak_test
for f in tests/00_supabase_stub.sql migrations/*.sql tests/10_rls_test.sql tests/20_features_test.sql tests/30_v2_test.sql tests/40_age_test.sql tests/50_ratings_test.sql tests/60_spam_test.sql tests/70_search_test.sql tests/80_block_test.sql tests/90_writer_test.sql tests/95_discovery_test.sql tests/96_trash_test.sql tests/97_timeline_test.sql tests/98_beta_test.sql tests/99_spoiler_test.sql tests/99b_push_test.sql tests/99c_appeal_test.sql tests/99d_terms_test.sql tests/99e_community_test.sql tests/99f_dm_test.sql tests/99g_friend_test.sql tests/99h_group_test.sql tests/99i_room_test.sql tests/99j_curated_test.sql tests/99k_notif_test.sql tests/99l_sanction_test.sql tests/99m_story_test.sql tests/99n_private_test.sql tests/99o_story_editor_test.sql tests/99p_explore_test.sql tests/99q_post_options_test.sql tests/99r_dm_pin_test.sql tests/99s_limits_test.sql tests/99t_post_images_test.sql tests/99u_foryou_test.sql tests/99v_age_rating_test.sql tests/99w_shelf_test.sql tests/99x_copyright_test.sql tests/99y_story_ref_test.sql; do psql -d yaprak_test -v ON_ERROR_STOP=1 -q -f "$f"; done
