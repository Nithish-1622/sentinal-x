package com.sentinelx.reasoning.api;

import com.sentinelx.reasoning.domain.KnowledgeCatalog;
import com.sentinelx.reasoning.domain.KnowledgeCatalog.KnowledgePack;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/knowledge/packs")
public class KnowledgeController {
    private final KnowledgeCatalog catalog;

    public KnowledgeController(KnowledgeCatalog catalog) {
        this.catalog = catalog;
    }

    @GetMapping
    public List<KnowledgePack> packs() {
        return catalog.packs();
    }

    @GetMapping("/{packId}")
    public KnowledgePack pack(@PathVariable String packId) {
        try {
            return catalog.pack(packId);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, exception.getMessage(), exception);
        }
    }
}
