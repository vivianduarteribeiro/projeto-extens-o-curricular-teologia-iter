select cron.unschedule('update-overdue-installments-daily');

select cron.schedule(
  'update-overdue-installments-daily',
  '0 3 * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://kxvnomdljtvmcxdgqofl.supabase.co/functions/v1/update-overdue-installments',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', 'df045dddbcc1cbbadc48f1729319f1ab71ed1281a98ec36373b60d4b6d4c3f7f'
    ),
    body := '{}'::jsonb
  );
  $cron$
);