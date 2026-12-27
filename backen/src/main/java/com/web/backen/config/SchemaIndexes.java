package com.web.backen.config;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Locale;

/** Optional site indexes on both the MySQL service and the durable H2 preview. */
public final class SchemaIndexes {
    private SchemaIndexes() {}

    /** All names and DDL come from static migrations, never from the request. */
    public static boolean createIfMissing(Connection connection, String table, String index, String ddl)
            throws SQLException {
        var metadata = connection.getMetaData();
        // H2 folds unquoted table names to upper case. MySQL may preserve them.
        String stored = metadata.storesUpperCaseIdentifiers() ? table.toUpperCase(Locale.ROOT) : table;
        try (ResultSet indexes = metadata.getIndexInfo(connection.getCatalog(), null, stored, false, false)) {
            while (indexes.next()) {
                if (index.equalsIgnoreCase(indexes.getString("INDEX_NAME"))) return false;
            }
        }
        try (Statement statement = connection.createStatement()) {
            statement.execute(ddl);
        }
        return true;
    }
}
